import { useState, useRef, useEffect } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

// The complete list of 78 job titles grouped into 8 logical domain categories
const JOB_CATEGORIES = [
  {
    domain: "Tech",
    titles: [
      "Software Engineer",
      "Senior Software Engineer",
      "Frontend Developer",
      "Backend Developer",
      "Full Stack Developer",
      "Mobile App Developer (iOS)",
      "Mobile App Developer (Android)",
      "DevOps Engineer",
      "Site Reliability Engineer",
      "Cloud Engineer",
      "Cloud Architect",
      "Machine Learning Engineer",
      "Deep Learning Engineer",
      "AI Engineer",
      "Data Engineer",
      "NLP Engineer",
      "Computer Vision Engineer",
      "MLOps Engineer",
      "QA Engineer",
      "Automation Test Engineer",
      "Embedded Systems Engineer",
      "Firmware Engineer",
      "Hardware Engineer",
      "Systems Engineer",
      "Network Engineer",
      "Security Engineer",
      "Cybersecurity Analyst",
      "Penetration Tester",
      "Solutions Architect",
      "Enterprise Architect",
      "Blockchain Developer",
      "Game Developer",
      "AR/VR Developer",
      "Robotics Engineer",
      "System Administrator",
      "Site Engineer",
      "Salesforce Developer",
      "Web Developer",
      "WordPress Developer",
      "PHP Developer",
      "Java Developer",
      "Python Developer",
      ".NET Developer",
      "React Developer",
      "Node.js Developer"
    ]
  },
  {
    domain: "Data & Analytics",
    titles: [
      "Data Scientist",
      "Data Analyst",
      "Business Intelligence Analyst",
      "Data Architect",
      "Research Scientist",
      "Database Administrator",
      "Database Engineer",
      "Data Warehouse Engineer",
      "Big Data Engineer",
      "Analytics Engineer"
    ]
  },
  {
    domain: "Product & Design",
    titles: [
      "Product Manager",
      "Technical Product Manager",
      "UI/UX Designer",
      "Product Designer",
      "Graphic Designer",
      "Technical Writer"
    ]
  },
  {
    domain: "Management",
    titles: [
      "Technical Lead",
      "Engineering Manager",
      "Project Manager",
      "Scrum Master"
    ]
  },
  {
    domain: "Sales & Marketing",
    titles: [
      "Growth Marketing Analyst",
      "Digital Marketing Specialist",
      "Content Writer",
      "Sales Engineer"
    ]
  },
  {
    domain: "Finance & Operations",
    titles: [
      "Finance Analyst",
      "Operations Manager",
      "Business Analyst",
      "SAP Consultant",
      "ERP Consultant"
    ]
  },
  {
    domain: "HR & Recruiting",
    titles: [
      "HR Executive",
      "Recruiter"
    ]
  },
  {
    domain: "Customer-Facing",
    titles: [
      "Customer Success Manager",
      "Technical Support Engineer",
      "IT Support Engineer"
    ]
  }
];

// Helper to get flat list of visible items based on current query and expanded domain.
function getVisibleItems(q, expDomain) {
  const visible = [];
  if (q.trim() === "") {
    JOB_CATEGORIES.forEach((category) => {
      visible.push({
        type: "category",
        domain: category.domain
      });
      if (expDomain === category.domain) {
        category.titles.forEach((title) => {
          visible.push({
            type: "title",
            title,
            domain: category.domain
          });
        });
      }
    });
  } else {
    // Filter matching titles across all domains
    JOB_CATEGORIES.forEach((category) => {
      category.titles.forEach((title) => {
        if (title.toLowerCase().includes(q.toLowerCase())) {
          visible.push({
            type: "title",
            title,
            domain: category.domain
          });
        }
      });
    });

    // Add custom selection option if there's no exact match in the dataset
    const exactMatch = JOB_CATEGORIES.some((category) =>
      category.titles.some((title) => title.toLowerCase() === q.trim().toLowerCase())
    );
    if (q.trim() !== "" && !exactMatch) {
      visible.push({
        type: "custom",
        title: q.trim()
      });
    }
  }
  return visible;
}

export default function JobTitleSelect({ value, onChange, required = true, error, label = "Job Title" }) {
  const [prevValue, setPrevValue] = useState(value);
  const [query, setQuery] = useState(value || "");
  const [open, setOpen] = useState(false);
  const [expandedDomain, setExpandedDomain] = useState(null);
  const [highlight, setHighlight] = useState(0);
  const wrapperRef = useRef(null);

  // Sync prop value to query state during rendering to avoid useEffect cascading renders
  if (value !== prevValue) {
    setPrevValue(value);
    setQuery(value || "");
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
        setHighlight(0);
        setExpandedDomain(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const visibleItems = getVisibleItems(query, expandedDomain);

  function commit(val) {
    setQuery(val);
    onChange(val);
    setOpen(false);
    setHighlight(0);
    setExpandedDomain(null);
  }

  function handleKeyDown(e) {
    if (!open) return;

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();

      const currentItem = visibleItems[highlight];
      if (!currentItem) return;

      let nextExpanded = expandedDomain;

      // Expand a collapsed category header if ArrowDown is pressed on it
      if (e.key === "ArrowDown") {
        if (currentItem.type === "category" && expandedDomain !== currentItem.domain) {
          nextExpanded = currentItem.domain;
        }
      }

      setExpandedDomain(nextExpanded);

      // Recalculate visible items immediately with the updated expanded state
      const nextVisibleItems = getVisibleItems(query, nextExpanded);

      // Find the index of the previously highlighted item in the new list to maintain focus
      let currentIdxInNext = nextVisibleItems.findIndex((item) => {
        if (item.type === "category" && currentItem.type === "category") {
          return item.domain === currentItem.domain;
        }
        if (item.type === "title" && currentItem.type === "title") {
          return item.title === currentItem.title;
        }
        return false;
      });

      // If the item fell inside a collapsed group, fallback to its parent category header
      if (currentIdxInNext === -1) {
        if (currentItem.type === "title") {
          currentIdxInNext = nextVisibleItems.findIndex(
            (item) => item.type === "category" && item.domain === currentItem.domain
          );
        }
      }

      if (currentIdxInNext === -1) {
        currentIdxInNext = 0;
      }

      // Move highlight up or down from that target index
      const targetIdx = e.key === "ArrowDown"
        ? Math.min(currentIdxInNext + 1, nextVisibleItems.length - 1)
        : Math.max(currentIdxInNext - 1, 0);

      setHighlight(targetIdx);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const currentItem = visibleItems[highlight];
      if (currentItem) {
        if (currentItem.type === "category") {
          setExpandedDomain((prev) => (prev === currentItem.domain ? null : currentItem.domain));
        } else if (currentItem.type === "title" || currentItem.type === "custom") {
          commit(currentItem.title);
        }
      } else {
        commit(query);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setHighlight(0);
      setExpandedDomain(null);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block font-semibold text-gray-900 dark:text-white mb-2">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <input
        type="text"
        value={query}
        required={required}
        placeholder="e.g. Software Engineer, ML Engineer..."
        className={`w-full rounded-xl border px-4 py-3 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          error ? "border-red-400 dark:border-red-500" : "border-gray-200 dark:border-gray-700"
        }`}
        onChange={(e) => {
          setQuery(e.target.value);
          onChange(e.target.value);
          setHighlight(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {error && <p className="text-sm text-red-500 mt-1">{error}</p>}

      {open && visibleItems.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg text-gray-700 dark:text-gray-200">
          {visibleItems.map((item, i) => {
            if (item.type === "category") {
              const isExpanded = expandedDomain === item.domain;
              return (
                <li
                  key={item.domain}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setExpandedDomain((prev) => (prev === item.domain ? null : item.domain));
                    setHighlight(i);
                  }}
                  className={`flex items-center justify-between px-4 py-2.5 cursor-pointer font-bold text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 border-b border-gray-200 dark:border-gray-700 hover:bg-slate-100 dark:hover:bg-slate-700 select-none ${
                    i === highlight ? "ring-2 ring-blue-300 dark:ring-blue-500 bg-slate-100 dark:bg-slate-700" : ""
                  }`}
                >
                  <span>{item.domain}</span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  )}
                </li>
              );
            } else if (item.type === "title") {
              return (
                <li
                  key={item.title}
                  onMouseDown={() => commit(item.title)}
                  className={`py-2 cursor-pointer text-gray-700 dark:text-gray-300 ${
                    query.trim() === "" ? "px-6" : "px-4"
                  } ${
                    i === highlight
                      ? "bg-blue-50 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-medium"
                      : "hover:bg-gray-50 dark:hover:bg-gray-700/30"
                  }`}
                >
                  <span>{item.title}</span>
                  {query.trim() !== "" && (
                    <span className="text-gray-400 dark:text-gray-500 text-xs ml-2">
                      · {item.domain}
                    </span>
                  )}
                </li>
              );
            } else if (item.type === "custom") {
              return (
                <li
                  key="custom-selection"
                  onMouseDown={() => commit(item.title)}
                  className={`px-4 py-2.5 cursor-pointer text-blue-600 dark:text-blue-400 border-t border-gray-100 dark:border-gray-700 ${
                    i === highlight
                      ? "bg-blue-50 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-medium"
                      : "hover:bg-gray-50 dark:hover:bg-gray-700/30"
                  }`}
                >
                  Use "{item.title}"
                </li>
              );
            }
            return null;
          })}
        </ul>
      )}
    </div>
  );
}


