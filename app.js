(function () {
  const { jsPDF } = window.jspdf;

  const state = {
    fileName: "",
    buildOrder: null,
    pdfBlob: null,
    pdfUrl: ""
  };

  const fileInput = document.getElementById("file-input");
  const statusBanner = document.getElementById("status-banner");
  const summaryGrid = document.getElementById("summary-grid");
  const previewCaption = document.getElementById("preview-caption");
  const previewFrame = document.getElementById("pdf-preview");
  const previewPlaceholder = document.getElementById("preview-placeholder");
  const downloadButton = document.getElementById("download-button");
  const printButton = document.getElementById("print-button");

  const resourceLabels = {
    food: "Food",
    wood: "Wood",
    gold: "Gold",
    stone: "Stone",
    builder: "Builders"
  };

  fileInput.addEventListener("change", handleFileSelection);
  downloadButton.addEventListener("click", downloadPdf);
  printButton.addEventListener("click", printPdf);

  function handleFileSelection(event) {
    const [file] = event.target.files || [];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    setStatus("Reading build order file...", "");

    reader.onload = function onLoad(loadEvent) {
      try {
        const parsed = JSON.parse(String(loadEvent.target.result || ""));
        validateBuildOrder(parsed);

        state.fileName = file.name;
        state.buildOrder = parsed;

        renderSummary(parsed, file.name);
        buildPdfPreview(parsed, file.name);
      } catch (error) {
        resetPdfState();
        renderEmptySummary();
        setStatus(error.message || "Could not parse the selected file.", "error");
      }
    };

    reader.onerror = function onError() {
      resetPdfState();
      renderEmptySummary();
      setStatus("The browser could not read the selected file.", "error");
    };

    reader.readAsText(file);
  }

  function validateBuildOrder(data) {
    if (!data || typeof data !== "object") {
      throw new Error("The selected file does not contain a valid build order object.");
    }

    if (!Array.isArray(data.build_order)) {
      throw new Error("This file is missing the build_order array used to build the PDF.");
    }
  }

  function buildPdfPreview(data, fileName) {
    const doc = createPdfDocument(data, fileName);
    const blob = doc.output("blob");

    if (state.pdfUrl) {
      URL.revokeObjectURL(state.pdfUrl);
    }

    state.pdfBlob = blob;
    state.pdfUrl = URL.createObjectURL(blob);

    previewFrame.src = state.pdfUrl;
    previewFrame.style.display = "block";
    previewPlaceholder.style.display = "none";
    downloadButton.disabled = false;
    printButton.disabled = false;
    previewCaption.textContent = `${data.name || fileName} • ${data.civilization || "Civilization unknown"}`;
    setStatus(`Preview ready for ${data.name || fileName}.`, "success");
  }

  function createPdfDocument(data, fileName) {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 42;
    const contentWidth = pageWidth - margin * 2;
    const title = data.name || stripExtension(fileName) || "AOE4 Build Order";

    doc.setFillColor(245, 234, 216);
    doc.rect(0, 0, pageWidth, 150, "F");

    doc.setFillColor(159, 63, 36);
    doc.roundedRect(margin, 34, contentWidth, 90, 18, 18, "F");

    doc.setTextColor(255, 247, 239);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    doc.text(title, margin + 22, 68);

    const cursorY = 152;

    const body = data.build_order.map(function mapStep(step, index) {
      return [
        String(index + 1),
        formatMaybe(step.age, "Age -"),
        formatCount(step.population_count),
        formatCount(step.villager_count),
        formatResources(step.resources),
        formatNotes(step.notes)
      ];
    });

    doc.autoTable({
      startY: cursorY,
      head: [["#", "Age", "Population", "Villagers", "Resource Split", "Notes"]],
      body: body,
      theme: "grid",
      margin: { left: margin, right: margin, bottom: 38 },
      headStyles: {
        fillColor: [116, 38, 17],
        textColor: [255, 247, 239],
        fontStyle: "bold",
        lineColor: [227, 210, 193]
      },
      bodyStyles: {
        fontSize: 9,
        cellPadding: 6,
        lineColor: [227, 210, 193],
        textColor: [31, 27, 24],
        valign: "top"
      },
      alternateRowStyles: {
        fillColor: [252, 248, 242]
      },
      columnStyles: {
        0: { cellWidth: 24, halign: "center" },
        1: { cellWidth: 54 },
        2: { cellWidth: 64 },
        3: { cellWidth: 58 },
        4: { cellWidth: 138 },
        5: { cellWidth: "auto" }
      },
      didDrawPage: function drawFooter(hook) {
        const pageHeight = doc.internal.pageSize.getHeight();
        doc.setDrawColor(227, 210, 193);
        doc.line(margin, pageHeight - 24, pageWidth - margin, pageHeight - 24);
        doc.setFontSize(9);
        doc.setTextColor(104, 90, 81);
        doc.text(title, margin, pageHeight - 10);
        doc.text(
          `Page ${hook.pageNumber}`,
          pageWidth - margin,
          pageHeight - 10,
          { align: "right" }
        );
      }
    });

    return doc;
  }

  function renderSummary(data, fileName) {
    const stepCount = data.build_order.length;
    const noteCount = data.build_order.reduce(function count(acc, step) {
      return acc + (Array.isArray(step.notes) ? step.notes.length : 0);
    }, 0);
    const ages = new Set(data.build_order.map(function getAge(step) {
      return step.age;
    }).filter(Boolean));

    summaryGrid.innerHTML = [
      makeSummaryCard("Build Name", data.name || stripExtension(fileName) || "Untitled"),
      makeSummaryCard("Civilization", data.civilization || "Unknown"),
      makeSummaryCard("Author", data.author || "Unknown"),
      makeSummaryCard("Steps", String(stepCount)),
      makeSummaryCard("Distinct Ages", String(ages.size || 0)),
      makeSummaryCard("Notes", String(noteCount))
    ].join("");
  }

  function renderEmptySummary() {
    summaryGrid.innerHTML = [
      '<article class="summary-card empty-card">',
      '  <span>Nothing loaded yet</span>',
      '  <p>Choose a file to generate a preview and populate build details.</p>',
      '</article>'
    ].join("");
    previewCaption.textContent = "Load a build order to render a preview.";
  }

  function makeSummaryCard(label, value) {
    return [
      '<article class="summary-card">',
      `  <label>${escapeHtml(label)}</label>`,
      `  <strong>${escapeHtml(value)}</strong>`,
      '</article>'
    ].join("");
  }

  function downloadPdf() {
    if (!state.pdfBlob) {
      return;
    }

    const fileName = `${stripExtension(state.fileName) || "aoe4-build-order"}.pdf`;
    const link = document.createElement("a");
    link.href = state.pdfUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function printPdf() {
    if (!state.pdfUrl) {
      return;
    }

    const frame = document.createElement("iframe");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    frame.src = state.pdfUrl;

    frame.onload = function onLoad() {
      const targetWindow = frame.contentWindow;
      if (targetWindow) {
        targetWindow.focus();
        targetWindow.print();
      }

      window.setTimeout(function cleanup() {
        frame.remove();
      }, 1000);
    };

    document.body.appendChild(frame);
  }

  function resetPdfState() {
    if (state.pdfUrl) {
      URL.revokeObjectURL(state.pdfUrl);
    }

    state.pdfBlob = null;
    state.pdfUrl = "";
    previewFrame.removeAttribute("src");
    previewFrame.style.display = "none";
    previewPlaceholder.style.display = "grid";
    downloadButton.disabled = true;
    printButton.disabled = true;
    previewCaption.textContent = "Load a build order to render a preview.";
  }

  function setStatus(message, statusClass) {
    statusBanner.textContent = message;
    statusBanner.className = "status-banner" + (statusClass ? ` ${statusClass}` : "");
  }

  function formatMaybe(value, fallback) {
    if (value === null || value === undefined || value === "") {
      return fallback;
    }

    return `Age ${value}`;
  }

  function formatCount(value) {
    if (value === null || value === undefined || value < 0) {
      return "-";
    }

    return String(value);
  }

  function formatResources(resources) {
    if (!resources || typeof resources !== "object") {
      return "-";
    }

    const entries = Object.keys(resourceLabels)
      .filter(function hasValue(key) {
        return resources[key] !== undefined && resources[key] !== null && resources[key] >= 0;
      })
      .map(function toLabel(key) {
        return `${resourceLabels[key]} ${resources[key]}`;
      });

    return entries.length ? entries.join("\n") : "-";
  }

  function formatNotes(notes) {
    if (!Array.isArray(notes) || notes.length === 0) {
      return "-";
    }

    return notes.map(function bullet(note) {
      return `• ${note}`;
    }).join("\n");
  }

  function stripExtension(name) {
    return String(name || "").replace(/\.[^.]+$/, "");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  window.addEventListener("beforeunload", function cleanupBlob() {
    if (state.pdfUrl) {
      URL.revokeObjectURL(state.pdfUrl);
    }
  });
})();