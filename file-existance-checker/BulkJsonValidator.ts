const fs = require("fs");
const path = require("path");

// ---------------- CONFIG ----------------
const JSON_DIR = path.join(__dirname, "Jsonfiles");
const OUTPUT_ROOT = path.join(__dirname, "Output");
const FILE_ROOT = "E:\\";

// Timestamp folder
const now = new Date();
const timeStamp = now.toISOString().replace(/[:T]/g, "-").split(".")[0];
const MAIN_OUTPUT = path.join(OUTPUT_ROOT, `TestResults_${timeStamp}`);
fs.mkdirSync(MAIN_OUTPUT, { recursive: true });

// ---------------- LOAD METADATA ----------------
const boardPath = path.join(JSON_DIR, "boards.json");
const subjectPath = path.join(JSON_DIR, "subjectlist.json");
const topicPath = path.join(JSON_DIR, "topiclist.json");

let boardSet = new Set();
let subjectSet = new Set();
let topicMap = new Map();

try {
    if (fs.existsSync(boardPath)) {
        const bd = JSON.parse(fs.readFileSync(boardPath, "utf-8"));
        bd.data.forEach(b => {
            // Board itself
            // But we need to validate distinct board_id + class_id combinations from the "grade" array
            if (b.grade) {
                b.grade.forEach(g => {
                    // Key: board_id_class_id
                    boardSet.add(`${g.board_id}_${g.class_id}`);
                });
            }
        });
    }
    if (fs.existsSync(subjectPath)) {
        const sd = JSON.parse(fs.readFileSync(subjectPath, "utf-8"));
        sd.data.forEach(s => {
            // Key: board_id_class_id_subject_id
            subjectSet.add(`${s.board_id}_${s.class_id}_${s.subject_id}`);
        });
    }
    if (fs.existsSync(topicPath)) {
        const td = JSON.parse(fs.readFileSync(topicPath, "utf-8"));
        td.data.forEach(t => {
            // Key: board_id_class_id_subject_id_topic_id
            const key = `${t.board_id}_${t.class_id}_${t.subject_id}_${t.topic_id}`;
            topicMap.set(key, t.topic_name || "Unknown Topic");
        });
    }
} catch (e) {
    console.error("Error loading metadata JSONs:", e.message);
}


// --------------------------------------
// Helpers
// --------------------------------------
function findJsonFiles(dir) {
    let result = [];
    const items = fs.readdirSync(dir, { withFileTypes: true });
    // Files to exclude from content processing
    const exclude = ["boards.json", "subjectlist.json", "topiclist.json"];

    for (const item of items) {
        const full = path.join(dir, item.name);
        if (item.isFile() && item.name.toLowerCase().endsWith(".json")) {
            if (!exclude.includes(item.name.toLowerCase())) {
                result.push(full);
            }
        } else if (item.isDirectory()) {
            result = result.concat(findJsonFiles(full));
        }
    }
    return result;
}

function findFileRecursive(root, filename) {
    const items = fs.readdirSync(root, { withFileTypes: true });
    for (const item of items) {
        const full = path.join(root, item.name);
        if (item.isFile() && item.name.toLowerCase() === filename.toLowerCase()) {
            return full;
        }
        if (item.isDirectory()) {
            const found = findFileRecursive(full, filename);
            if (found) return found;
        }
    }
    return null;
}
// buildHTML function
function buildHTML(title, rows, summary) {
    return `
<!DOCTYPE html>
<html>
<head>
<title>${title}</title>
<style>
body { font-family: Arial; margin: 20px; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #ccc; padding: 8px; }
th { background: #4CAF50; color: white; }
.pass { color: green; font-weight: bold; }
.fail { color: red; font-weight: bold; }
.summary { background: #FFE082; font-weight: bold; }
</style>
</head>
<body>

<h2>${title}</h2>

<table class="summary">
<tr>
<td>Total Files Checked</td>
<td>${summary.checked}</td>
</tr>
<tr>
<td>Passed</td>
<td>${summary.passed}</td>
</tr>
<tr>
<td>Failed</td>
<td>${summary.failed}</td>
</tr>
</table>

<br>

<table>
<tr>
<th>Source JSON</th>
<th>Filename</th>
<th>Status</th>
<th>Metadata</th>
<th>File Path</th>
<th>Topic Name</th>
<th>Content Name</th>
<th>Board Check</th>
<th>Subject Check</th>
<th>Topic Check</th>
</tr>
${rows.join("\n")}
</table>

</body>
</html>`;
}

// --------------------------------------
// MAIN EXECUTION
// --------------------------------------

const jsonFiles = findJsonFiles(JSON_DIR);


const allFailRows = [];
let totalChecked = 0;
let totalPassed = 0;
let totalFailed = 0;

jsonFiles.forEach(jsonFile => {

    const jsonName = path.basename(jsonFile, ".json");
    // Removed creating per-JSON result folders

    const jsonData = JSON.parse(fs.readFileSync(jsonFile, "utf-8"));

    jsonData.data.forEach(item => {
        const { filename, content_path, format, topic_id, subject_id, class_id, board_id, display_name } = item;

        // Metadata Verification Keys
        const keyBoard = `${board_id}_${class_id}`;
        const keySubject = `${board_id}_${class_id}_${subject_id}`;
        const keyTopic = `${board_id}_${class_id}_${subject_id}_${topic_id}`;

        // Check Metadata first
        const isBoardOk = boardSet.has(keyBoard);
        const isSubjectOk = subjectSet.has(keySubject);
        const isTopicOk = topicMap.has(keyTopic);

        // Filter: Only capture data if ALL metadata checks are "Found"
        if (!isBoardOk || !isSubjectOk || !isTopicOk) {
            return; // Ignore data with warnings
        }

        const topicName = topicMap.get(keyTopic) || "Unknown";
        const contentName = display_name || "Unknown";

        totalChecked++;

        const ext = format.startsWith(".") ? format : `.${format}`;
        const targetFile = filename + ext;

        let foundPath = null;
        let expectedPath = "Path not defined in JSON";

        if (content_path) {
            const cleanPath = content_path.replace(/\//g, "\\");
            const fullTry = path.join(FILE_ROOT, cleanPath, targetFile);
            expectedPath = fullTry;
            if (fs.existsSync(fullTry)) foundPath = fullTry;
        }

        const meta = `Topic:${topic_id}, Subject:${subject_id}, Class:${class_id}, Board:${board_id}`;

        if (foundPath) {
            totalPassed++;
        } else {
            totalFailed++;

            const boardCell = `<span style="color:green">Found</span>`;
            const subjectCell = `<span style="color:green">Found</span>`;
            const topicCell = `<span style="color:green">Found</span>`;

            allFailRows.push(`
<tr>
<td>${jsonName}</td>
<td>${targetFile}</td>
<td class="fail">❌ FAIL</td>
<td>${meta}</td>
<td>${expectedPath}</td>
<td>${topicName}</td>
<td>${contentName}</td>
<td>${boardCell}</td>
<td>${subjectCell}</td>
<td>${topicCell}</td>
</tr>`);
        }
    });

    // Removed per-file HTML generation
});

// Create Global HTML file
fs.writeFileSync(
    path.join(MAIN_OUTPUT, "Failed.html"),
    buildHTML(`ALL FAILED FILES`, allFailRows, { checked: totalChecked, passed: totalPassed, failed: totalFailed })
);

console.log("✅ All JSON files processed successfully");
console.log(`📊 Summary: Checked: ${totalChecked} | Passed: ${totalPassed} | Failed: ${totalFailed}`);
console.log("📂 Reports created at:", MAIN_OUTPUT);