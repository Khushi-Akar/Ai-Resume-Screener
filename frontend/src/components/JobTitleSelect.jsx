import { useState, useRef, useEffect } from "react";

// 60+ common job titles. Feel free to trim/extend this list.
export const JOB_TITLES = [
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
  "Data Scientist",
  "Data Analyst",
  "Data Engineer",
  "Business Intelligence Analyst",
  "Research Scientist",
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
  "Database Administrator",
  "Database Engineer",
  "Solutions Architect",
  "Enterprise Architect",
  "Technical Lead",
  "Engineering Manager",
  "Product Manager",
  "Technical Product Manager",
  "Project Manager",
  "Scrum Master",
  "Business Analyst",
  "UI/UX Designer",
  "Product Designer",
  "Graphic Designer",
  "Blockchain Developer",
  "Game Developer",
  "AR/VR Developer",
  "Robotics Engineer",
  "IT Support Engineer",
  "Technical Support Engineer",
  "System Administrator",
  "Site Engineer",
  "Salesforce Developer",
  "SAP Consultant",
  "ERP Consultant",
  "Web Developer",
  "WordPress Developer",
  "PHP Developer",
  "Java Developer",
  "Python Developer",
  ".NET Developer",
  "React Developer",
  "Node.js Developer",
  "Data Warehouse Engineer",
  "Big Data Engineer",
  "Analytics Engineer",
  "Growth Marketing Analyst",
  "Digital Marketing Specialist",
  "Content Writer",
  "Technical Writer",
  "Customer Success Manager",
  "Sales Engineer",
  "HR Executive",
  "Recruiter",
  "Operations Manager",
  "Finance Analyst",
];

/**
 * Searchable job-title combobox.
 * - Type to filter the suggestion list
 * - Click a suggestion OR keep typing a custom title (not restricted to the list)
 * - Reports the current value up via onChange on every keystroke/selection
 */
export default function JobTitleSelect({ value, onChange, required = true, error }) {
  const [query, setQuery] = useState(value || "");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapperRef = useRef(null);

  useEffect(() => {
    setQuery(value || "");
  }, [value]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered =
    query.trim() === ""
      ? JOB_TITLES.slice(0, 8)
      : JOB_TITLES.filter((t) => t.toLowerCase().includes(query.toLowerCase())).slice(0, 8);

  function commit(val) {
    setQuery(val);
    onChange(val);
    setOpen(false);
  }

  function handleKeyDown(e) {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[highlight]) commit(filtered[highlight]);
      else commit(query);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block font-semibold text-gray-900 mb-2">
        Job Title {required && <span className="text-red-500">*</span>}
      </label>
      <input
        type="text"
        value={query}
        required={required}
        placeholder="e.g. Software Engineer, ML Engineer..."
        className={`w-full rounded-xl border px-4 py-3 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          error ? "border-red-400" : "border-gray-200"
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

      {open && filtered.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
          {filtered.map((title, i) => (
            <li
              key={title}
              onMouseDown={() => commit(title)}
              className={`px-4 py-2 cursor-pointer text-gray-700 ${
                i === highlight ? "bg-blue-50 text-blue-700" : "hover:bg-gray-50"
              }`}
            >
              {title}
            </li>
          ))}
          {query.trim() !== "" && !JOB_TITLES.some((t) => t.toLowerCase() === query.toLowerCase()) && (
            <li
              onMouseDown={() => commit(query)}
              className="px-4 py-2 cursor-pointer text-blue-600 border-t border-gray-100 hover:bg-blue-50"
            >
              Use "{query}"
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
