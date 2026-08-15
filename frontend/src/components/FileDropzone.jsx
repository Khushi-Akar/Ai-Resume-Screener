import { useState, useRef } from "react";

function DocIcon({ state, prefix }) {
  let stroke = "#CBD5E1";
  if (state === "done") {
    stroke = prefix === "ip" ? "#10B981" : "#0F9D6C";
  } else if (state === "active") {
    stroke = prefix === "up" ? "#4F46E5" : prefix === "tj" ? "#0D9488" : "#F59E0B";
  }

  const strokeWidth = prefix === "ip" ? "2" : "1.6";
  const svgStyle = prefix === "ip" ? { width: 34, height: 42 } : {};
  const containerClass = prefix === "ip" ? "ip-doc-icon" : `${prefix}-doc-icon`;

  return (
    <div className={containerClass}>
      <svg viewBox="0 0 46 58" fill="none" style={svgStyle}>
        <rect x="1" y="1" width="44" height="56" rx="4" stroke={stroke} strokeWidth={strokeWidth} />
        <path d="M9 16h20M9 24h28M9 32h28M9 40h18" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" opacity="0.75" />
      </svg>
    </div>
  );
}

export default function FileDropzone({
  file,
  onFileSelect,
  onFileRemove,
  classNamePrefix,
  onValidationError,
  placeholderTitle = "Drag your PDF here, or <span>browse</span>",
  placeholderSub = "PDF ONLY · MAX 5MB",
  accept = "application/pdf",
  maxSizeBytes = 5 * 1024 * 1024,
  acceptErrorMessage = "Only PDF files are supported.",
  sizeErrorMessage = "File is larger than 5MB."
}) {
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    if (e.type === "dragover" || e.type === "dragenter") {
      setDragActive(true);
    } else if (e.type === "dragleave" || e.type === "drop") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const droppedFile = e.dataTransfer.files?.[0];
    validateAndSelectFile(droppedFile);
  };

  const handleFileInputChange = (e) => {
    const selectedFile = e.target.files?.[0];
    validateAndSelectFile(selectedFile);
  };

  const validateAndSelectFile = (f) => {
    if (!f) return;
    if (f.type !== accept) {
      onValidationError?.(acceptErrorMessage);
      return;
    }
    if (f.size > maxSizeBytes) {
      onValidationError?.(sizeErrorMessage);
      return;
    }
    onFileSelect(f);
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  // Resolve prefix classnames
  const dropzoneClass = `${classNamePrefix}-dropzone`;
  const inputClass = `${classNamePrefix}-file-input`;
  const dropTitleClass = classNamePrefix === "ip" ? "ip-drop-text" : `${classNamePrefix}-drop-title`;
  const dropSubClass = classNamePrefix === "ip" ? "ip-drop-subtext" : `${classNamePrefix}-drop-sub`;
  const fileResultClass = classNamePrefix === "ip" ? "ip-file-details" : `${classNamePrefix}-file-result`;
  const fileNameClass = `${classNamePrefix}-file-name`;
  const fileRemoveClass = `${classNamePrefix}-file-remove`;

  const dragActiveStateClass = dragActive ? "drag-active" : "";
  const hasFileStateClass = file ? "has-file" : "";

  return (
    <div
      className={`${dropzoneClass} ${dragActiveStateClass} ${hasFileStateClass}`}
      onDragEnter={handleDrag}
      onDragOver={handleDrag}
      onDragLeave={handleDrag}
      onDrop={handleDrop}
      onClick={handleClick}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        className={inputClass}
        onClick={(e) => e.stopPropagation()}
        onChange={handleFileInputChange}
      />
      {!file ? (
        <>
          <DocIcon state={dragActive ? "active" : "idle"} prefix={classNamePrefix} />
          <p
            className={dropTitleClass}
            dangerouslySetInnerHTML={{ __html: placeholderTitle }}
          />
          <p className={dropSubClass}>{placeholderSub}</p>
        </>
      ) : (
        <>
          <DocIcon state="done" prefix={classNamePrefix} />
          <div className={fileResultClass}>
            <span className={fileNameClass}>{file.name}</span>
            <button
              type="button"
              className={fileRemoveClass}
              onClick={(e) => {
                e.stopPropagation();
                onFileRemove();
              }}
            >
              {classNamePrefix === "ip" ? "Remove" : "remove"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
