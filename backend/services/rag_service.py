import os
os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")

import chromadb
from chromadb.config import Settings
from chromadb.utils import embedding_functions
from typing import List
import uuid
import re
import logging

logger = logging.getLogger(__name__)

# Compatibility guard for ChromaDB 0.5.3 SQLite metadata decoding of seq_id
try:
    import chromadb.segment.impl.metadata.sqlite as chroma_sqlite
    _orig_decode_seq_id = chroma_sqlite._decode_seq_id

    def _safe_decode_seq_id(seq_id_val):
        if isinstance(seq_id_val, int):
            return seq_id_val
        return _orig_decode_seq_id(seq_id_val)

    chroma_sqlite._decode_seq_id = _safe_decode_seq_id
except Exception:
    pass

# =========================
# CONFIG
# =========================

EMBEDDING_MODEL = "all-MiniLM-L6-v2"

chroma_client = chromadb.PersistentClient(
    path="./chroma_db",
    settings=Settings(anonymized_telemetry=False)
)

try:
    embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(model_name=EMBEDDING_MODEL)
except Exception:
    embedding_fn = embedding_functions.DefaultEmbeddingFunction()

# =========================
# TEXT CHUNKING (IMPROVED)
# =========================

def chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> List[str]:
    """
    Sentence-aware chunking with overlap.
    Prevents context loss and avoids bad splits.
    """

    # Normalize whitespace
    text = " ".join(text.split())

    # Split into sentences
    sentences = re.split(r'(?<=[.!?]) +', text)

    chunks = []
    current_chunk = ""

    for sentence in sentences:
        # If adding sentence keeps chunk within limit
        if len(current_chunk) + len(sentence) <= chunk_size:
            current_chunk += " " + sentence
        else:
            if current_chunk.strip():
                chunks.append(current_chunk.strip())

            # overlap handling (keep last part of previous chunk)
            current_chunk = current_chunk[-overlap:] + " " + sentence if (overlap and current_chunk) else sentence

    if current_chunk.strip():
        chunks.append(current_chunk.strip())

    return chunks

# =========================
# STORE IN VECTOR DB
# =========================

def store_resume_in_vector_db(session_id: int, resume_text: str, jd_text: str) -> int:
    """
    Store resume + JD chunks in ChromaDB.
    Each session gets its own isolated collection.
    """

    collection_name = f"session_{session_id}"

    # Delete old session data if exists
    try:
        chroma_client.delete_collection(collection_name)
    except Exception:
        pass

    collection = chroma_client.create_collection(
        name=collection_name,
        embedding_function=embedding_fn
    )

    resume_chunks = chunk_text(resume_text)
    jd_chunks = chunk_text(jd_text)

    all_chunks = resume_chunks + jd_chunks

    all_ids = [str(uuid.uuid4()) for _ in all_chunks]

    all_metadata = (
        [{"source": "resume"} for _ in resume_chunks] +
        [{"source": "jd"} for _ in jd_chunks]
    )

    collection.add(
        documents=all_chunks,
        ids=all_ids,
        metadatas=all_metadata
    )

    return len(all_chunks)

# =========================
# RETRIEVAL (RAG SEARCH)
# =========================

def retrieve_relevant_context(session_id: int, query: str, n_results: int = 5) -> str:
    """
    Retrieve most relevant chunks for a query.
    """

    collection_name = f"session_{session_id}"

    try:
        collection = chroma_client.get_collection(
            name=collection_name,
            embedding_function=embedding_fn
        )
    except Exception as e:
        logger.error("Collection not found or error: %s", e)
        return ""

    # Improve query quality
    query_text = f"{query} skills experience technologies requirements"

    results = collection.query(
        query_texts=[query_text],
        n_results=n_results
    )

    if results and results.get("documents"):
        chunks = results["documents"][0]
        return "\n\n".join(chunks)

    return ""

# =========================
# DELETE SESSION DATA
# =========================

def delete_session_vectors(session_id: int):
    """
    Delete all vectors for a session.
    """

    try:
        chroma_client.delete_collection(f"session_{session_id}")
    except Exception as e:
        logger.error("Delete collection error: %s", e)


def get_jobs_collection():
    return chroma_client.get_or_create_collection(
        name="job_postings",
        embedding_function=embedding_fn,
        metadata={"hnsw:space": "cosine"}
    )


def store_job_posting(
    title: str,
    company: str,
    description: str,
    location: str = "Remote",
    salary_range: str = "Not Specified",
    source_url: str = ""
):
    collection = get_jobs_collection()
    doc_id = str(uuid.uuid4())
    # Format document text to represent the complete job posting content
    document_text = f"Job Title: {title}\nCompany: {company}\nDescription: {description}\nLocation: {location}\nSalary: {salary_range}"

    collection.add(
        documents=[document_text],
        ids=[doc_id],
        metadatas=[{
            "title": title,
            "company": company,
            "description": description,
            "location": location,
            "salary_range": salary_range,
            "source_url": source_url or ""
        }]
    )


def find_matching_jobs(resume_text: str, top_k: int = 5) -> List[dict]:
    collection = get_jobs_collection()
    
    # Print the count of jobs in the collection when queried
    logger.debug("Jobs in collection when queried: %s", collection.count())
    
    if collection.count() == 0:
        return []
        
    chunks = chunk_text(resume_text)
    if not chunks:
        chunks = [resume_text] if resume_text.strip() else [""]

    merged_jobs = {}
    for chunk in chunks:
        results = collection.query(
            query_texts=[chunk],
            n_results=min(top_k, collection.count())
        )
        
        if results and results.get("documents"):
            documents = results["documents"][0]
            metadatas = results["metadatas"][0]
            distances = results["distances"][0]
            ids = results["ids"][0]
            
            for i in range(len(documents)):
                job_id = ids[i]
                meta = metadatas[i]
                dist = distances[i]
                
                # Cosine similarity conversion
                similarity = max(0.0, min(100.0, (1.0 - dist) * 100.0))
                score = round(similarity, 1)
                
                if job_id not in merged_jobs:
                    merged_jobs[job_id] = {
                        "id": job_id,
                        "title": meta.get("title", "Unknown Role"),
                        "company": meta.get("company", "Unknown Company"),
                        "description": meta.get("description", "")[:200],  # first 200 chars
                        "match_score": score,
                        "location": meta.get("location", "Remote"),
                        "salary_range": meta.get("salary_range", "Not Specified"),
                        "source_url": meta.get("source_url", "")
                    }
                else:
                    if score > merged_jobs[job_id]["match_score"]:
                        merged_jobs[job_id]["match_score"] = score
                        
    sorted_matches = list(merged_jobs.values())
    sorted_matches.sort(key=lambda x: x["match_score"], reverse=True)
    return sorted_matches[:top_k]


def seed_job_postings_if_empty():
    collection = get_jobs_collection()
    if collection.count() >= 5:
        logger.info("Job postings collection is already seeded. Count: %s", collection.count())
        return
        
    logger.info("Seeding job postings collection with 30 realistic sample JDs...")
    
    # (title, company, description, location, salary_range, source_url)
    # NOTE: these are illustrative sample postings for demo/dev purposes.
    # source_url points to each company's general careers page rather than
    # a specific live listing, since these descriptions are synthetic.
    sample_jobs = [
        # Data Scientist
        ("Data Scientist", "Google", 
         "We are seeking a senior Data Scientist to join our Core Search Infrastructure team. You will leverage statistical modeling, predictive analytics, and big data technology to enhance search relevance. Requirements include 4+ years of experience with Python, R, and SQL. You must be skilled in using Pandas, NumPy, Scikit-Learn, and TensorFlow or PyTorch for building predictive models. Experience with distributed computing systems like Apache Spark and Google Cloud Platform (GCP) or BigQuery is highly desirable. Strong communication skills are essential as you will present findings to cross-functional engineering partners. The role involves designing A/B experiments and optimizing algorithmic search components.", 
         "Mountain View, CA", "$150,000 - $210,000", "https://careers.google.com/jobs/results/"),
        ("Data Scientist", "Microsoft", 
         "Microsoft's Azure AI team is looking for a Data Scientist to work on telemetry analysis and user engagement modeling. In this role, you will design advanced data pipelines, analyze user interaction patterns, and build machine learning classifiers. Proficiency in Python, SQL, and database concepts is required. You will utilize Scikit-Learn, Pandas, and SciPy to perform feature engineering and predictive analysis. Experience with big data frameworks like Hadoop or Spark, and visualization tools such as PowerBI is a major asset. Strong understanding of experimental design, statistical significance testing, and metrics logging is crucial. Join us to transform cloud telemetry into actionable insights.", 
         "Redmond, WA", "$140,000 - $195,000", "https://careers.microsoft.com/"),
        ("Data Scientist", "Amazon", 
         "Amazon Fulfillment Technologies is searching for a Data Scientist to optimize supply chain algorithms and logistics efficiency. Candidates must have extensive experience in Python, SQL, and relational databases. You will develop optimization models using Scikit-Learn, Pandas, Statsmodels, and Gurobi. A solid grasp of machine learning algorithms, clustering, regression, and timeseries forecasting is required. You will work closely with data engineers to manage huge datasets in AWS, utilizing services like Redshift, S3, and EMR. Excellent problem-solving skills and the ability to operate in a fast-paced environment are key to succeeding in this role.", 
         "Seattle, WA", "$145,000 - $200,000", "https://www.amazon.jobs/"),
        ("Data Scientist", "Flipkart", 
         "Flipkart is seeking a Data Scientist for our Customer Personalization division. You will build recommendation engines, click-through-rate (CTR) estimators, and user segmentation models. Solid coding in Python and expert-level SQL queries are mandatory. Hands-on experience with Pandas, Scikit-Learn, XGBoost, and deep learning frameworks like TensorFlow is necessary. Experience working with big data infrastructure like Hive, Spark, and Kafka will give you a significant advantage. The ideal candidate has a strong mathematical foundation in probability, statistics, and linear algebra. You will translate customer data into personalized shopping experiences.", 
         "Bengaluru, India", "₹1,800,000 - ₹3,000,000", "https://www.flipkartcareers.com/"),
        ("Data Scientist", "Zomato", 
         "Zomato's logistics and delivery team is looking for a Data Scientist to optimize route efficiency and predict delivery times. You will build predictive algorithms, analyze geographical datasets, and perform demand forecasting. Proficiency in Python and advanced SQL queries is required. You will work with geospatial libraries like Geopandas, Shapely, and standard ML tools like Pandas, Scikit-Learn, and LightGBM. Experience in deploying models to production using FastAPI and Docker is highly preferred. Join our team to tackle complex logistics challenges and make food delivery faster.", 
         "Gurugram, India", "₹1,500,000 - ₹2,500,000", "https://www.zomato.com/careers"),

        # Machine Learning Engineer
        ("Machine Learning Engineer", "Meta", 
         "Meta is looking for a Machine Learning Engineer to work on Ads Integrity. You will develop ML models to detect policy violations and fraudulent activities. Experience with Python, C++, and PyTorch is required. You must have deep knowledge of training deep neural networks, handling imbalanced datasets, and implementing custom loss functions. Experience with large-scale deep learning pipelines, GPU acceleration (CUDA), and distributed training is highly valued. You will collaborate with product security teams to build robust systems protecting our advertising ecosystem. Strong software engineering practices, testing, and debugging are essential.", 
         "Menlo Park, CA", "$160,000 - $225,000", "https://www.metacareers.com/"),
        ("Machine Learning Engineer", "Apple", 
         "Apple is seeking an ML Engineer to join the Siri Core Understanding team. You will build natural language processing (NLP) models, speech synthesis pipelines, and text understanding systems. Expert programming skills in Python and C++ are required. Hands-on experience with PyTorch, TensorFlow, and CoreML is necessary. You will design, train, and optimize models for on-device execution, requiring knowledge of quantization, pruning, and low-latency inference. A solid background in NLP, transformer architectures, and sequence-to-sequence models is crucial. Help us build the next generation of Siri.", 
         "Cupertino, CA", "$155,000 - $215,000", "https://jobs.apple.com/"),
        ("Machine Learning Engineer", "OpenAI", 
         "OpenAI is hiring an ML Engineer to work on fine-tuning and safety alignment of large language models (LLMs). You will write code to train, evaluate, and scale LLMs using reinforcement learning from human feedback (RLHF). Strong proficiency in Python and deep learning frameworks (PyTorch) is required. You should be familiar with distributed deep learning libraries like Megatron-LM or DeepSpeed and training models on large clusters. Strong systems programming and software engineering skills are critical for debugging distributed system failures. You will design tools to measure and mitigate model bias.", 
         "San Francisco, CA", "$200,000 - $350,000", "https://openai.com/careers/"),
        ("Machine Learning Engineer", "Nvidia", 
         "Nvidia is looking for an ML Engineer for our Autonomous Vehicles Deep Learning team. You will research and deploy deep learning models for object detection, lane tracking, and behavioral cloning. Expert-level Python and C++ programming is required. Experience with PyTorch, CUDA, TensorRT, and model compilation techniques is essential. You must understand deep neural network architectures, convolutional networks, and temporal models like RNNs or Transformers. Experience working on embedded systems or hardware accelerators is a huge plus. Help us push Autopilot AI.", 
         "Santa Clara, CA", "$160,000 - $230,050", "https://www.nvidia.com/en-us/about-nvidia/careers/"),
        ("Machine Learning Engineer", "Anthropic", 
         "Anthropic is seeking an ML Engineer to join our safety and alignment team. You will design training pipelines for large language models, implement constitutional AI techniques, and evaluate safety metrics. High proficiency in Python and PyTorch is required. Experience with distributed training on GPU/TPU clusters and optimization techniques is a must. You should have a deep understanding of transformers, prompt optimization, and model evaluation protocols. This role requires collaboration with safety researchers to develop beneficial systems.", 
         "San Francisco, CA", "$190,000 - $280,000", "https://www.anthropic.com/careers"),

        # Computer Vision Engineer
        ("Computer Vision Engineer", "Tesla", 
         "Tesla is seeking a Computer Vision Engineer to join our Autopilot Vision team. You will design, train, and deploy deep neural networks for real-time video processing, semantic segmentation, and 3D reconstruction. Candidates must have expert programming skills in Python and C++. Deep understanding of neural network architectures, PyTorch, CUDA, and OpenCV is required. Experience optimizing neural networks for low-latency embedded hardware is highly valued. You will work on processing high-frame-rate multi-camera feeds to create a dense 3D representation of the world.", 
         "Palo Alto, CA", "$165,000 - $240,000", "https://www.tesla.com/careers"),
        ("Computer Vision Engineer", "Waymo", 
         "Waymo is looking for a Computer Vision Engineer to work on perception and object tracking for self-driving cars. You will build algorithms for sensor fusion, LIDAR point cloud processing, and camera-based classification. High proficiency in C++ and Python is required. Deep experience with OpenCV, PyTorch, TensorFlow, and point cloud libraries (PCL) is needed. You should understand 3D geometric computer vision, camera calibration, and state estimation filters. Help us build the most experienced driver in the world by creating highly accurate real-time perception models.", 
         "Mountain View, CA", "$160,000 - $220,000", "https://waymo.com/careers/"),
        ("Computer Vision Engineer", "Samsung", 
         "Samsung is hiring a Computer Vision Engineer for our Mobile Camera Technology division. You will develop image processing and computer vision algorithms for smartphone cameras, focusing on HDR, night mode, and depth estimation. Proficiency in Python and C++ is required. You will work with OpenCV, PyTorch, and Android NDK. Experience in model optimization, quantization, and deployment on mobile NPUs using frameworks like TensorFlow Lite or SNPE is highly preferred. Help us enhance mobile photography.", 
         "San Jose, CA", "$135,05 - $185,000", "https://www.samsung.com/us/careers/"),
        ("Computer Vision Engineer", "Qualcomm", 
         "Qualcomm is seeking a Computer Vision Engineer to develop software tools and SDKs for on-chip hardware acceleration. You will optimize computer vision algorithms for Qualcomm Snapdragon Adreno and Hexagon processors. Strong skills in C++, Python, and OpenCV are required. You must have experience in mobile computer vision, deep learning compilers (TVM, ONNX), and hardware-level optimization. Knowledge of image processing pipelines (ISP), camera calibration, and visual-inertial odometry (VIO) is highly desirable.", 
         "San Diego, CA", "$140,000 - $190,000", "https://www.qualcomm.com/company/careers"),
        ("Computer Vision Engineer", "Bosch", 
         "Bosch is searching for a Computer Vision Engineer to work on automated driver assistance systems (ADAS). You will design camera-based pedestrian detection, sign recognition, and lane departure warning algorithms. Solid programming in C++ and Python is required. Experience with OpenCV, PyTorch, and automotive software standards (AUTOSAR) is preferred. You will perform hardware-in-the-loop (HIL) testing and validate models against real-world test drive datasets. Help us increase road safety.", 
         "Detroit, MI", "$120,000 - $160,000", "https://www.bosch.com/careers/"),

        # Software Engineer - Python
        ("Software Engineer - Python", "Uber", 
         "Uber is looking for a Software Engineer - Python to join our Marketplace Dynamics team. You will build and scale high-throughput microservices responsible for dynamic pricing, dispatching, and driver supply forecasting. Expert knowledge of Python and backend frameworks like FastAPI or Flask is required. You should be experienced with relational databases (PostgreSQL, MySQL) and caching systems (Redis, Memcached). Strong understanding of distributed systems, concurrency, async programming (Asyncio), and messaging systems (Kafka, RabbitMQ) is essential.", 
         "San Francisco, CA", "$150,000 - $210,000", "https://www.uber.com/us/en/careers/"),
        ("Software Engineer - Python", "Airbnb", 
         "Airbnb is hiring a Software Engineer - Python to work on the Payments Infrastructure group. You will design secure, fault-tolerant transactional workflows and ledger systems. Expert Python programming and experience with Django or FastAPI are required. You must have a strong foundation in database design, transactions, SQL, and database migration. Experience with AWS cloud infrastructure (EC2, RDS, S3) and CI/CD pipelines (GitHub Actions, Jenkins) is necessary. Help us create a seamless global payment experience.", 
         "San Francisco, CA", "$145,000 - $205,050", "https://careers.airbnb.com/"),
        ("Software Engineer - Python", "Stripe", 
         "Stripe is seeking a Software Engineer - Python to develop developer-facing APIs, billing infrastructure, and payout engines. High proficiency in Python and familiarity with Ruby or Go is required. You should understand RESTful API design, database modeling, and writing comprehensive test suites. Experience building high-availability financial ledger systems or payment integrations is a big asset. You must care deeply about code quality, testing, documentation, and developer experience. Help us build Stripe Billing.", 
         "Seattle, WA", "$155,000 - $220,000", "https://stripe.com/jobs"),
        ("Software Engineer - Python", "Razorpay", 
         "Razorpay is hiring a Software Engineer - Python for our merchant onboarding and dashboard services. You will build robust APIs, manage partner integrations, and optimize database queries. Expert-level Python with Flask, Django, or FastAPI is required. You should be highly skilled in PostgreSQL, MongoDB, and Redis caching. Experience with Docker, Kubernetes, and microservice architectures is preferred. You will work in a fast-paced fintech environment and write clean, scalable, and well-tested code.", 
         "Bengaluru, India", "₹1,400,000 - ₹2,400,000", "https://razorpay.com/jobs/"),
        ("Software Engineer - Python", "PhonePe", 
         "PhonePe is looking for a Software Engineer - Python to design high-performance transactional microservices. You will collaborate with product managers to develop backend features, optimize API latency, and scale data processing systems. Excellent Python programming with experience in async frameworks (Sanic, FastAPI, Tornado) is required. You should be familiar with database technologies (MySQL, Cassandra) and message queues (Kafka). Join us to build backend platforms that support payment users.", 
         "Bengaluru, India", "₹1,500,000 - ₹2,600,000", "https://www.phonepe.com/careers/"),

        # Data Analyst
        ("Data Analyst", "McKinsey", 
         "McKinsey is seeking a Data Analyst to join our client engagement analytics team. You will clean large business datasets, perform exploratory data analysis, and build analytical dashboards to solve strategic problems. Highly proficient in SQL and Python (Pandas, NumPy) is required. Experience with business intelligence (BI) visualization tools like Tableau, PowerBI, or Looker is essential. You must possess strong communication skills to explain analytical insights to C-level executives. Work with client data across retail and finance.", 
         "New York, NY", "$95,000 - $135,000", "https://www.mckinsey.com/careers"),
        ("Data Analyst", "Deloitte", 
         "Deloitte is hiring a Data Analyst for our Risk Advisory and Compliance practice. You will analyze corporate transactions, perform compliance audits, and identify operational risks using statistical methods. Requirements include strong SQL querying skills and Python experience for scripting and ETL tasks. Experience with relational databases, Excel, and data visualization tools is required. You should be detailed-oriented with excellent analytical and documentation skills. Help client organizations optimize their operational controls.", 
         "Chicago, IL", "$85,000 - $120,000", "https://www2.deloitte.com/us/en/careers.html"),
        ("Data Analyst", "PwC", 
         "PwC is looking for a Data Analyst to work on forensic technology and dispute resolution datasets. You will conduct data mining, anomaly detection, and reconstruction of complex financial transactions. Expert SQL and Python skills are required. Experience using data parsing and scraping libraries, alongside visualization platforms like PowerBI, is highly valued. You should understand database schemas, data normalization, and data validation techniques. Help us solve complex financial investigations.", 
         "Boston, MA", "$90,000 - $125,000", "https://www.pwc.com/careers"),
        ("Data Analyst", "KPMG", 
         "KPMG is seeking a Data Analyst to assist with corporate tax and audit automation. You will design data ingestion pipelines, clean financial ledgers, and automate manual report generation using scripts. Proficiency in SQL, Python (Pandas, OpenPyXL), and Alteryx is required. You should have experience with visualization tools and be comfortable querying relational database management systems. Join our team to transform tax advisory services using modern analytics.", 
         "Dallas, TX", "$80,000 - $115,000", "https://www.kpmguscareers.com/"),
        ("Data Analyst", "BCG", 
         "BCG is looking for a Data Analyst to support our growth and marketing analytics teams. You will analyze marketing campaign performance, customer churn, and customer lifetime value (CLV) metrics. High proficiency in Python (Pandas, Matplotlib, Seaborn) and SQL is required. Experience with web analytics tools (Google Analytics, Mixpanel) and A/B testing metrics is highly preferred. You will turn raw website logs and marketing performance metrics into strategic growth recommendations.", 
         "San Francisco, CA", "$100,000 - $140,000", "https://careers.bcg.com/"),

        # AI Research Engineer
        ("AI Research Engineer", "DeepMind", 
         "Google DeepMind is looking for an AI Research Engineer to help push the frontier of artificial general intelligence. You will implement and scale state-of-the-art deep reinforcement learning, neural architecture search, and multimodal transformer models. Expert coding in Python and deep learning frameworks like JAX or PyTorch is required. Experience with distributed training on TPU v5 pods, Ray cluster orchestration, and custom hardware accelerators is highly valued. You must have a strong theoretical understanding of machine learning.", 
         "London, UK", "£110,000 - £170,000", "https://deepmind.google/careers/"),
        ("AI Research Engineer", "Microsoft Research", 
         "Microsoft Research (MSR) is hiring an AI Research Engineer for the AI Frontiers team. You will research and build novel neural network architectures, focusing on neural symbolic reasoning, code generation, and sparse transformers. High proficiency in Python and PyTorch is required. Experience with distributed computing frameworks (Deepspeed, Megatron-LM) and model optimization (quantization, kernels) is necessary. Help us advance the state of the art in foundation models and collaborative AI systems.", 
         "Cambridge, UK", "£105,000 - £165,000", "https://careers.microsoft.com/"),
        ("AI Research Engineer", "Adobe", 
         "Adobe is seeking an AI Research Engineer for our Creative Intelligence Lab. You will develop generative AI models for image, video, and audio synthesis, contributing directly to products like Adobe Firefly. Strong Python programming and experience with PyTorch or TensorFlow are required. You should understand diffusion models, generative adversarial networks (GANs), and visual transformer architectures. Help us design and optimize AI models that empower creative professionals.", 
         "San Jose, CA", "$160,000 - $220,000", "https://www.adobe.com/careers.html"),
        ("AI Research Engineer", "Salesforce", 
         "Salesforce AI Research is looking for an AI Research Engineer to build agentic workflow models and conversational AI agents. You will design, train, and test models capable of planning, API calling, and tool usage in enterprise scenarios. Proficient Python coding and deep learning (PyTorch, HuggingFace) skills are required. Experience in reinforcement learning, tool-use fine-tuning, and structured output generation is highly preferred. Join us to develop autonomous agents.", 
         "Palo Alto, CA", "$150,000 - $210,000", "https://www.salesforce.com/company/careers/"),
        ("AI Research Engineer", "IBM", 
         "IBM Research is hiring an AI Research Engineer to work on neuro-symbolic AI and automated model explainability. You will build training pipelines, write custom optimization loops, and implement explainable AI (XAI) frameworks. Expert skills in Python and PyTorch or TensorFlow are required. Experience with graph neural networks (GNNs), knowledge graphs, and open-source ML pipelines is highly valued. Help us develop trustworthy, explainable, and robust AI models.", 
         "Yorktown Heights, NY", "$130,000 - $180,000", "https://www.ibm.com/careers")
    ]
    
    for title, company, description, location, salary_range, source_url in sample_jobs:
        store_job_posting(title, company, description, location, salary_range, source_url)
        
    logger.info("Successfully seeded %s job postings.", len(sample_jobs))