/* ==========================================================================
   TAB 3: SURVEY SYSTEM
   ========================================================================== */
const SURVEY_KEY = "meditation_survey_history", DRAFT_KEY = "meditation_survey_draft";
let surveyData = null, openSurveyId = null;

const readStore = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; } };
const findSurvey = id => surveyData && surveyData.surveys.find(s => s.id === id);
const levelOf = score => surveyData.levels.reduce((found, l, i) => score >= l.min ? i : found, 0);
const pct = raw => Math.round(raw * 2.5); // hiển thị thang 100, dữ liệu vẫn lưu 10–40
const dots = i => "●".repeat(i + 1) + "○".repeat(3 - i);
function getDraft() {
    const d = readStore(DRAFT_KEY, null);
    return d && findSurvey(d.id) ? d : null;
}
// Bản ghi cũ (chưa có surveyId) dùng thang ngược: quy đổi khi hiển thị, không sửa dữ liệu gốc
const toView = r => r.surveyId ? r : { ...r, surveyId: "mat-ho", score: 50 - r.score };

async function loadSurveys() {
    try {
        const data = await (await fetch("surveys.json")).json();
        data.surveys = data.surveys.filter(s => {
            const ok = s.id && s.advice?.length === 4 && s.questions?.length === 10 && s.questions.every(q => q.options?.length === 4);
            if (!ok) console.warn("Bài khảo sát sai cấu trúc:", s.id);
            return ok;
        });
        surveyData = data;
        document.getElementById("history-filter").innerHTML = `<option value="">Tất cả bài</option>` + data.surveys.map(s => `<option value="${s.id}">${s.title}</option>`).join("");
        openSurveyId = getDraft()?.id || null;
        renderSurveyList();
        renderSurveyHistory();
    } catch (e) {
        console.error(e);
        document.getElementById("survey-root").innerHTML = "<p>Chưa tải được bài khảo sát. Bạn hãy tải lại trang.</p>";
    }
}
document.addEventListener("DOMContentLoaded", loadSurveys);

function renderSurveyList() {
    const draft = getDraft(), history = readStore(SURVEY_KEY, []).map(toView);
    let lastGroup = "";
    document.getElementById("survey-root").innerHTML = `<p class="survey-guide">Chọn <strong>một bài</strong> bạn muốn soi lại hôm nay. Không cần làm hết cả ${surveyData.surveys.length} bài.</p>` + surveyData.surveys.map(s => {
        const mine = draft?.id === s.id, last = history.find(r => r.surveyId === s.id);
        const status = mine ? `Tiếp tục (${draft.answers.filter(Boolean).length}/10)` : last ? "Làm lại" : "Bắt đầu";
        const recent = last ? `<small class="survey-last">Lần gần nhất: ${surveyData.levels[levelOf(last.score)].name} · ${pct(last.score)}/100</small>` : "";
        const heading = surveyData.surveys.length > 8 && s.group !== lastGroup ? `<h4 class="survey-group">${lastGroup = s.group}</h4>` : "";
        return `${heading}<div class="survey-item${draft && !mine ? " locked" : ""}">
            <button type="button" class="survey-head" aria-expanded="${openSurveyId === s.id}" onclick="toggleSurvey('${s.id}')">
                <span><strong>${s.title}</strong><small>${s.intro}</small>${recent}</span><em>${status}</em>
            </button>${openSurveyId === s.id ? surveyForm(s, mine ? draft.answers : []) : ""}</div>`;
    }).join("");
}

function surveyForm(s, answers) {
    return `<form id="mindfulness-form" novalidate onsubmit="processSurvey(event)">${s.questions.map((q, i) => `
        <div class="survey-question"><p class="q-title">${i + 1}. ${q.q}</p>${q.options.map((o, j) => `
            <label class="radio-option"><input type="radio" name="q${i}" value="${j + 1}" ${answers[i] === j + 1 ? "checked" : ""} onchange="saveAnswer(${i}, ${j + 1})"> ${o}</label>`).join("")}
        </div>`).join("")}
        <p class="survey-warning" role="alert" hidden></p>
        <button type="submit" class="btn-primary survey-submit">Soi Lại Tâm Trí</button>
        <button type="button" class="btn-danger-light" id="survey-drop" onclick="dropSurvey()" ${getDraft() ? "" : "hidden"}>Bỏ bài này</button>
    </form>`;
}

function surveyModal(title, message, okText, onOk, cancelText = "Giữ lại", onCancel) {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `<div class="modal-content survey-modal" role="dialog" aria-modal="true">
        <h3 class="modal-title">${title}</h3><p>${message}</p>
        <button type="button" class="btn-primary">${cancelText}</button>
        <button type="button" class="survey-danger">${okText}</button></div>`;
    const [keep, ok] = overlay.querySelectorAll("button");
    keep.onclick = () => { overlay.remove(); onCancel?.(); };
    ok.onclick = () => { overlay.remove(); onOk(); };
    overlay.onclick = e => { if (e.target === overlay) overlay.remove(); };
    document.body.appendChild(overlay);
}

function openSurvey(id) {
    openSurveyId = id;
    renderSurveyList();
}

function toggleSurvey(id) {
    const draft = getDraft();
    if (draft && draft.id !== id) {
        surveyModal("Bạn còn một bài đang dở", `Hoàn thành hoặc bỏ bài “${findSurvey(draft.id).title}” để bắt đầu bài khác.`,
            "Bỏ bài đó", () => { localStorage.removeItem(DRAFT_KEY); openSurvey(id); },
            "Làm tiếp bài đang dở", () => openSurvey(draft.id));
        return;
    }
    openSurvey(openSurveyId === id ? null : id);
}

function saveAnswer(index, value) {
    const first = !getDraft();
    const draft = getDraft() || { id: openSurveyId, answers: Array(10).fill(0) };
    draft.answers[index] = value;
    const form = document.getElementById("mindfulness-form");
    form.querySelectorAll(".survey-question")[index].classList.remove("missing");
    form.querySelector(".survey-warning").hidden = true;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    if (first) document.querySelectorAll(".survey-item").forEach((el, i) => el.classList.toggle("locked", surveyData.surveys[i].id !== draft.id));
    document.getElementById("survey-drop").hidden = false;
    document.querySelector(`.survey-head[aria-expanded="true"] em`).textContent = `Tiếp tục (${draft.answers.filter(Boolean).length}/10)`;
}

function dropSurvey() {
    surveyModal("Bỏ bài đang làm?", "Các câu bạn đã chọn sẽ không được lưu.", "Bỏ bài này",
        () => { localStorage.removeItem(DRAFT_KEY); openSurvey(null); }, "Làm tiếp");
}

function processSurvey(event) {
    event.preventDefault();
    const data = new FormData(event.target);
    const answers = Array.from({ length: 10 }, (_, i) => Number(data.get(`q${i}`)));
    const questions = event.target.querySelectorAll(".survey-question");
    const missing = answers.filter(v => !v).length;
    if (missing) {
        questions.forEach((q, i) => q.classList.toggle("missing", !answers[i]));
        const warning = event.target.querySelector(".survey-warning");
        warning.textContent = `Còn ${missing} câu đang chờ bạn lắng nghe. Hãy trả lời đủ 10 câu nhé.`;
        warning.hidden = false;
        questions[answers.indexOf(0)].scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }
    const survey = findSurvey(openSurveyId), score = answers.reduce((a, b) => a + b, 0);
    const i = levelOf(score), level = surveyData.levels[i];

    const history = readStore(SURVEY_KEY, []);
    history.unshift({
        date: new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }),
        score, state: level.name, surveyId: survey.id
    });
    localStorage.setItem(SURVEY_KEY, JSON.stringify(history.slice(0, 20)));
    localStorage.removeItem(DRAFT_KEY);
    openSurveyId = null;

    document.getElementById("score-number").innerText = `${pct(score)} / 100`;
    document.getElementById("score-status-text").innerText = `${level.name} ${dots(i)}`;
    document.getElementById("advice-text").innerText = [level.comment, survey.advice[i], i === 0 ? surveyData.support : ""].filter(Boolean).join("\n\n");
    const box = document.getElementById("survey-result-box");
    box.classList.remove("hidden");
    renderSurveyList();
    renderSurveyHistory();
    box.scrollIntoView({ behavior: 'smooth' });
}

function closeSurveyResult() {
    document.getElementById("survey-result-box").classList.add("hidden");
    document.getElementById("survey-form-block").scrollIntoView({ behavior: 'smooth' });
}

function renderSurveyHistory() {
    if (!surveyData) return;
    const filter = document.getElementById("history-filter").value;
    const rows = readStore(SURVEY_KEY, []).map(toView).filter(r => !filter || r.surveyId === filter);
    document.getElementById("history-list").innerHTML = rows.map(r => {
        const i = levelOf(r.score);
        return `<li><div><strong>${findSurvey(r.surveyId)?.title || "Bài đã gỡ"}</strong><br>${pct(r.score)}/100 · ${surveyData.levels[i].name} ${dots(i)}</div><span class="history-date">${r.date}</span></li>`;
    }).join("") || `<li class="empty-history">Chưa có lần soi lại nào.</li>`;
}

function clearSurveyHistory() {
    surveyModal("Xóa lịch sử khảo sát?", "Toàn bộ kết quả đã lưu sẽ mất và không khôi phục được.", "Xóa",
        () => { localStorage.removeItem(SURVEY_KEY); renderSurveyList(); renderSurveyHistory(); });
}

