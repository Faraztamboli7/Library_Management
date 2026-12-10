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
