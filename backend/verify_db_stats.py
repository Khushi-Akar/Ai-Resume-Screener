import sqlite3

conn = sqlite3.connect('resumedb.db')
cur = conn.cursor()

# Fetch latest technical MCQ questions
cur.execute("SELECT id, category, question_type, options, correct_answer FROM quiz_questions WHERE category = 'technical' AND question_type = 'mcq' ORDER BY id DESC LIMIT 5")
rows = cur.fetchall()

print("LATEST TECHNICAL MCQ ENTRIES:")
for row in rows:
    print("="*60)
    print(f"ID: {row[0]}")
    print(f"Category: {row[1]}")
    print(f"Question Type: {row[2]}")
    print(f"Options: {row[3]}")
    print(f"Correct Answer: {row[4]}")
    print("="*60)

conn.close()
