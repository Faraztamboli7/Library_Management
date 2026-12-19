import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
export function exportToCSV(filename, headers, rows) {
    const escape = (v) => {
        let s = String(v ?? "");
        if (/^[=+\-@\t\r]/.test(s))
            s = `'${s}`;
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}
export function exportToExcel(filename, sheetName, headers, rows) {
    const xmlEscape = (value) => String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const toRow = (row) => `<Row>${row.map((value) => {
        const safe = /^[=+\-@\t\r]/.test(String(value ?? "")) ? `'${String(value)}` : String(value ?? "");
        return `<Cell><Data ss:Type="String">${xmlEscape(safe)}</Data></Cell>`;
    }).join("")}</Row>`;
    const xml = `<?xml version="1.0"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${xmlEscape(sheetName)}"><Table>
 ${toRow(headers)}
 ${rows.map(toRow).join("\n")}
 </Table></Worksheet>
</Workbook>`;
    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.xls`;
    a.click();
    URL.revokeObjectURL(url);
}

export function exportCombinedCSV(filename, sections) {
    const escape = (value) => {
        const text = String(value ?? "");
        return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const csv = (sections ?? []).map((section) => [
        `[${section.title}]`,
        section.headers.map(escape).join(","),
        ...section.rows.map((row) => row.map(escape).join(",")),
        "",
    ].join("\n")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${filename}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
}

export function exportCompleteExcel(filename, sections) {
    const xmlEscape = (value) => String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const toRow = (row) => `<Row>${row.map((value) => `<Cell><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`).join("")}</Row>`;
    const safeSheetName = (title) => title.replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Report";
    const worksheets = (sections ?? []).map((section) => `
      <Worksheet ss:Name="${xmlEscape(safeSheetName(section.title))}">
        <Table>${toRow(section.headers)}${section.rows.map(toRow).join("")}</Table>
      </Worksheet>`).join("");
    const xml = `<?xml version="1.0"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${worksheets}</Workbook>`;
    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${filename}.xls`;
    anchor.click();
    URL.revokeObjectURL(url);
}
export function exportToPDF(title, filename, headers, rows) {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(title, 14, 16);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);
    autoTable(doc, {
        startY: 28,
        head: [headers],
        body: rows.map((r) => r.map((c) => String(c ?? ""))),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [30, 58, 138] },
    });
    doc.save(`${filename}.pdf`);
}

const pdfText = (value) => String(value ?? "").replace(/[^\x20-\x7E\n]/g, (char) => (
    char === "₹" ? "INR" : char === "→" ? "-" : ""
));

const escapeSvg = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

async function svgToPng(svg) {
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
        const image = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = url;
        });
        const canvas = document.createElement("canvas");
        canvas.width = 900;
        canvas.height = 420;
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/png");
    } finally {
        URL.revokeObjectURL(url);
    }
}

function barChartSvg(data) {
    const width = 900;
    const height = 420;
    const left = 78;
    const right = 24;
    const top = 25;
    const bottom = 70;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const max = Math.max(1, ...data.flatMap((item) => [Number(item.income || 0), Number(item.expenses || 0)]));
    const groupWidth = chartWidth / Math.max(1, data.length);
    const bars = data.map((item, index) => {
        const x = left + index * groupWidth + groupWidth * 0.18;
        const barWidth = Math.max(10, groupWidth * 0.16);
        const incomeHeight = chartHeight * (Number(item.income || 0) / max);
        const expenseHeight = chartHeight * (Number(item.expenses || 0) / max);
        return `
          <rect x="${x}" y="${top + chartHeight - incomeHeight}" width="${barWidth}" height="${incomeHeight}" rx="5" fill="#0b6b57"/>
          <rect x="${x + barWidth + 8}" y="${top + chartHeight - expenseHeight}" width="${barWidth}" height="${expenseHeight}" rx="5" fill="#d29b4a"/>
          <text x="${x + barWidth}" y="${height - 38}" text-anchor="middle" font-size="18" fill="#526b65">${escapeSvg(item.name)}</text>`;
    }).join("");
    const grid = Array.from({ length: 5 }, (_, index) => {
        const y = top + (chartHeight * index / 4);
        return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="#dfe8e4" stroke-width="1"/>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#fff"/>
      ${grid}${bars}
      <text x="${left}" y="18" font-size="16" fill="#526b65">Income / Expenses (INR)</text>
      <circle cx="${left}" cy="${height - 12}" r="6" fill="#0b6b57"/><text x="${left + 12}" y="${height - 7}" font-size="16" fill="#526b65">Income</text>
      <circle cx="${left + 100}" cy="${height - 12}" r="6" fill="#d29b4a"/><text x="${left + 112}" y="${height - 7}" font-size="16" fill="#526b65">Expenses</text>
    </svg>`;
}

function pieChartSvg(data) {
    const width = 900;
    const height = 420;
    const colors = ["#0b6b57", "#d16b65", "#48a996", "#d29b4a"];
    const total = data.reduce((sum, item) => sum + Number(item.value || 0), 0);
    const cx = 270;
    const cy = 210;
    const radius = 130;
    const point = (angle) => [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
    let angle = -Math.PI / 2;
    const slices = data.map((item, index) => {
        const portion = total ? Number(item.value || 0) / total : 0;
        const end = angle + portion * Math.PI * 2;
        const [x1, y1] = point(angle);
        const [x2, y2] = point(end);
        const largeArc = end - angle > Math.PI ? 1 : 0;
        const path = portion >= 0.999
            ? `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${colors[index % colors.length]}"/>`
            : `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z" fill="${colors[index % colors.length]}"/>`;
        angle = end;
        return path;
    }).join("");
    const legend = data.map((item, index) => `
      <rect x="550" y="${95 + index * 48}" width="18" height="18" rx="3" fill="${colors[index % colors.length]}"/>
      <text x="580" y="${110 + index * 48}" font-size="20" fill="#526b65">${escapeSvg(item.name)}: ${item.value}</text>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#fff"/>${slices}
      <circle cx="${cx}" cy="${cy}" r="68" fill="#fff"/>${legend}
    </svg>`;
}

function lineChartSvg(data) {
    const width = 900;
    const height = 420;
    const left = 78;
    const right = 24;
    const top = 25;
    const bottom = 70;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const max = Math.max(1, ...data.map((item) => Number(item.amount || 0)));
    const points = data.map((item, index) => {
        const x = data.length <= 1 ? left + chartWidth / 2 : left + (chartWidth * index / (data.length - 1));
        const y = top + chartHeight - chartHeight * (Number(item.amount || 0) / max);
        return [x, y];
    });
    const grid = Array.from({ length: 5 }, (_, index) => {
        const y = top + (chartHeight * index / 4);
        return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="#dfe8e4" stroke-width="1"/>`;
    }).join("");
    const polyline = points.map((point) => point.join(",")).join(" ");
    const dots = points.map((point, index) => `
      <circle cx="${point[0]}" cy="${point[1]}" r="6" fill="#0b6b57"/>
      <text x="${point[0]}" y="${height - 38}" text-anchor="middle" font-size="16" fill="#526b65">${escapeSvg(data[index]?.date)}</text>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#fff"/>${grid}
      ${points.length > 1 ? `<polyline points="${polyline}" fill="none" stroke="#0b6b57" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>` : ""}
      ${dots}
    </svg>`;
}

async function logoDataUrl() {
    try {
        const response = await fetch("/images/sahyadri-logo.jpg");
        if (!response.ok) return null;
        const blob = await response.blob();
        return await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(blob);
        });
    } catch {
        return null;
    }
}

export async function exportAnalyticsPDF({
    title,
    reportTitle,
    branchName,
    reportingPeriod = "All available data",
    headers,
    rows,
    summary,
    branchFinance = [],
    resourcePie = [],
    trendLine = [],
    filename,
    sections = [],
}) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const generated = new Date();
    const [logo, barImage, pieImage, lineImage] = await Promise.all([
        logoDataUrl(),
        svgToPng(barChartSvg(branchFinance)),
        svgToPng(pieChartSvg(resourcePie)),
        svgToPng(lineChartSvg(trendLine)),
    ]);

    const addHeader = (pageTitle) => {
        doc.setFillColor(11, 61, 51);
        doc.rect(0, 0, pageWidth, 27, "F");
        if (logo) {
            try { doc.addImage(logo, "JPEG", margin, 5, 17, 17); } catch {}
        }
        doc.setTextColor(255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(15);
        doc.text("Sahyadri Library", logo ? 35 : margin, 13);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text("Branch-Wise Reports & Analytics", logo ? 35 : margin, 19);
    };

    const addFooter = (pageNumber) => {
        const currentPage = pageNumber ?? doc.getCurrentPageInfo().pageNumber;
        const pageCount = doc.getNumberOfPages();
        doc.setDrawColor(220);
        doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
        doc.setTextColor(100);
        doc.setFontSize(8);
        doc.text("Sahyadri Library Management", margin, pageHeight - 7);
        doc.text(`Page ${currentPage} of ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: "right" });
    };

    addHeader(title || "Branch-Wise Reports & Analytics");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(82, 107, 101);
    doc.text(`Report: ${pdfText(reportTitle || "Branch-Wise Summary")}`, margin, 39);
    doc.text(`Scope: ${pdfText(branchName || "All Branches")}`, margin, 45);
    doc.text(`Reporting Period: ${pdfText(reportingPeriod)}`, margin, 51);
    doc.text(`Generated: ${generated.toLocaleString()}`, margin, 57);

    let y = 66;
    const cardWidth = (pageWidth - 28 - 9) / 4;
    const cards = [
        ["Branches", summary?.branches ?? 0],
        ["Enrolled Students", summary?.students ?? 0],
        ["Attendance Logs", summary?.attendance ?? 0],
        ["Borrowed Books", summary?.borrowedActive ?? 0],
    ];
    cards.forEach((card, index) => {
        const x = margin + index * (cardWidth + 3);
        doc.setFillColor(247, 251, 249);
        doc.setDrawColor(220, 232, 228);
        doc.roundedRect(x, y, cardWidth, 24, 3, 3, "FD");
        doc.setTextColor(82, 107, 101);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.text(card[0], x + 3, y + 7);
        doc.setTextColor(11, 61, 51);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);
        doc.text(pdfText(card[1]), x + 3, y + 18);
    });

    y = 97;
    doc.setTextColor(11, 61, 51);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Branch Revenue vs Expenses", margin, y);
    doc.addImage(barImage, "PNG", margin, y + 3, pageWidth - 28, 72);

    doc.addPage();
    addHeader(title || "Branch-Wise Reports & Analytics");
    doc.setTextColor(11, 61, 51);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Seats & Books Share", margin, 38);
    doc.addImage(pieImage, "PNG", margin, 41, pageWidth - 28, 62);
    doc.text("Collections Trend (INR)", margin, 112);
    doc.addImage(lineImage, "PNG", margin, 115, pageWidth - 28, 62);

    doc.addPage();
    addHeader(title || "Branch-Wise Reports & Analytics");

    if (sections.length > 0) {
        let sectionY = 38;
        sections.forEach((section) => {
            if (sectionY > pageHeight - 55) {
                doc.addPage();
                addHeader(title || "Branch-Wise Reports & Analytics");
                sectionY = 38;
            }
            doc.setTextColor(11, 61, 51);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(13);
            doc.text(pdfText(section.title), margin, sectionY);
            autoTable(doc, {
                startY: sectionY + 5,
                head: [section.headers],
                body: section.rows.map((row) => row.map((cell) => pdfText(cell))),
                styles: { fontSize: 7, cellPadding: 2.2, overflow: "linebreak" },
                headStyles: { fillColor: [11, 61, 51], textColor: [255, 255, 255], fontStyle: "bold" },
                alternateRowStyles: { fillColor: [247, 251, 249] },
                margin: { left: margin, right: margin, top: 27, bottom: 15 },
            });
            sectionY = (doc.lastAutoTable?.finalY ?? sectionY + 20) + 12;
        });
    } else {
        autoTable(doc, {
            startY: 38,
            head: [headers],
            body: rows.map((row) => row.map((cell) => pdfText(cell))),
            styles: { fontSize: 7, cellPadding: 2.2, overflow: "linebreak" },
            headStyles: { fillColor: [11, 61, 51], textColor: [255, 255, 255], fontStyle: "bold" },
            alternateRowStyles: { fillColor: [247, 251, 249] },
            margin: { left: margin, right: margin, top: 27, bottom: 15 },
        });
    }

    const totalPages = doc.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
        doc.setPage(page);
        addFooter(page);
    }
    doc.save(`${filename || "analytics_report"}.pdf`);
}
