import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";

const TargetIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4.2" /><circle cx="12" cy="12" r="0.6" fill="currentColor" />
  </svg>
);
const CheckCircleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="9" /><path d="M8.5 12.5l2.3 2.3L16 10" />
  </svg>
);
const PencilIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 20h4L18.5 9.5a2.1 2.1 0 00-3-3L5 17v3z" /><path d="M13.5 6.5l3 3" />
  </svg>
);
const FlameIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M12 3s-5 4.5-5 9a5 5 0 0010 0c0-1.2-.5-2-1-2.7.1 1.4-.7 2.2-1.5 2.2-1 0-1.5-.8-1.2-2C13.8 7 12 3 12 3z" />
  </svg>
);

const TOOLS = [
  {
    id: "tailor",
    icon: <TargetIcon />,
    title: "Tailor with JD",
    subtitle: "Rewrite your resume to match a specific job post",
    path: "/tailor",
    enabled: true,
  },
  {
    id: "ats-check",
    icon: <CheckCircleIcon />,
    title: "Free ATS Check",
    subtitle: "Score your resume in 30 seconds",
    path: "/upload",
    enabled: true,
  },
  {
    id: "pika-edit",
    icon: <PencilIcon />,
    title: "Edit Resume",
    subtitle: "Edit your PDF resume in its original design",
    path: "/edit",
    enabled: false,
  },
  {
    id: "roast",
    icon: <FlameIcon />,
    title: "AI Resume Roast",
    subtitle: "Brutally honest AI feedback in 60s",
    path: "/roast",
    enabled: false,
  },
];

export default function ToolsMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleSelect = (tool) => {
    if (!tool.enabled) return;
    setOpen(false);
    navigate(tool.path);
  };

  return (
    <div style={styles.wrap} ref={ref}>
      <button style={styles.trigger} onClick={() => setOpen((o) => !o)}>
        AI Tools <span style={{ ...styles.chev, transform: open ? "rotate(180deg)" : "none" }}>⌄</span>
      </button>

      {open && (
        <div style={styles.panel}>
          {TOOLS.map((tool) => {
            let chipStyle = { ...styles.iconChip };
            if (tool.id === 'tailor') {
              chipStyle.background = "#E6F8F6";
              chipStyle.color = "#0D9488";
            } else if (tool.id === 'ats-check') {
              chipStyle.background = "#EEF2FF";
              chipStyle.color = "#4F46E5";
            } else {
              chipStyle.background = "#F1F2F6";
              chipStyle.color = "#667085";
            }

            return (
              <button
                key={tool.id}
                style={{ ...styles.item, cursor: tool.enabled ? "pointer" : "default", opacity: tool.enabled ? 1 : 0.55 }}
                onClick={() => handleSelect(tool)}
                disabled={!tool.enabled}
              >
                <span style={chipStyle}>{tool.icon}</span>
                <span style={styles.itemText}>
                  <span style={styles.itemTitleRow}>
                    <span style={styles.itemTitle}>{tool.title}</span>
                    {!tool.enabled && <span style={styles.soon}>Coming soon</span>}
                  </span>
                  <span style={styles.itemSubtitle}>{tool.subtitle}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const styles = {
  wrap: { position: "relative", display: "inline-block" },
  trigger: {
    background: "none", border: "none", color: "inherit", fontSize: 15, fontWeight: 500,
    cursor: "pointer", display: "flex", alignItems: "center", gap: 5, padding: "6px 4px",
  },
  chev: { fontSize: 12, transition: "transform .15s ease" },
  panel: {
    position: "absolute", top: "calc(100% + 10px)", left: 0, width: 340,
    background: "#fff", border: "1px solid #E5E8F0", borderRadius: 16,
    boxShadow: "0 20px 45px rgba(16,21,31,0.14)", padding: 8, zIndex: 50,
  },
  item: {
    width: "100%", display: "flex", alignItems: "flex-start", gap: 12,
    background: "none", border: "none", borderRadius: 12, padding: "10px 10px", textAlign: "left",
  },
  iconChip: {
    width: 36, height: 36, borderRadius: 10, background: "#EAF0FF", color: "#2F5FFF",
    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  itemText: { display: "flex", flexDirection: "column", gap: 2 },
  itemTitleRow: { display: "flex", alignItems: "center", gap: 8 },
  itemTitle: { fontSize: 14.5, fontWeight: 700, color: "#10151F" },
  itemSubtitle: { fontSize: 12.5, color: "#667085" },
  soon: {
    fontSize: 10, fontWeight: 700, color: "#667085", background: "#F1F2F6",
    border: "1px solid #D3D8E4", borderRadius: 999, padding: "1px 7px",
  },
};
