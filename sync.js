/* ĐỒNG BỘ LỊCH SỬ TẬP VÀ KHẢO SÁT. Bài làm dở không đồng bộ. */
window.createZenSync = async function (app, auth, SDK) {
    const F = await import(SDK + "firebase-firestore.js");
    const db = F.getFirestore(app); // chỉ cache trong bộ nhớ, không lưu bản sao trên máy
    const KEY = "zenPracticeHistory", STATE = "zenSyncState", ANON = "zenAnonHistory";
    const pendingKey = uid => "zenPendingSync_" + uid;
    const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) || fallback; } catch (e) { return fallback; } };
    const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const state = () => read(STATE, null); // { uid, synced: { id: dấu vân tay } } = chủ của dữ liệu đang có trên máy
    const mark = r => JSON.stringify([r.duration, r.trackTitle, r.benefits]);
    const dirty = () => { const s = state(); return s ? read(KEY, []).filter(r => s.synced[r.id] !== mark(r)) : []; };
    const union = (a, b) => [...new Map([...a, ...b].map(r => [r.id, r])).values()].sort((x, y) => x.id - y.id);
    const limit = promise => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 10000))]);

    function redraw() { renderPracticeHistory(); renderDashboard(); renderRecap(); }

    // Ghi thời điểm sửa cho bản ghi mới/đã đổi, để bản mới hơn thắng
    function stamp() {
        const s = state();
        if (!s) return;
        s.stamped ||= {};
        const list = read(KEY, []).map(r => {
            if (s.synced[r.id] === mark(r) || s.stamped[r.id] === mark(r)) return r;
            s.stamped[r.id] = mark(r);
            return { ...r, updatedAt: Date.now() };
        });
        write(KEY, list); write(STATE, s);
    }

    // ---- Khảo sát ----
    const SURVEY = "meditation_survey_history", DRAFT = "meditation_survey_draft", ANON_SURVEY = "zenAnonSurvey";
    const pendingSurveyKey = uid => "zenPendingSurvey_" + uid;
    const surveyId = r => String(r.id || `${r.surveyId}|${r.date}|${r.score}`);
    const surveyTime = r => {
        if (r.id) return r.id;
        const m = /(\d+):(\d+)\D+(\d+)\/(\d+)\/(\d+)/.exec(r.date || "");
        return m ? new Date(m[5], m[4] - 1, m[3], m[1], m[2]).getTime() : 0;
    };
    // Gộp, bỏ bản ghi cũ hơn mốc xóa, giữ 20 bản mới nhất
    const mergeSurvey = (a, b, clearedAt) => [...new Map([...a, ...b].map(r => [surveyId(r), r])).values()]
        .filter(r => !clearedAt || (r.addedAt || surveyTime(r)) > clearedAt)
        .sort((x, y) => surveyTime(y) - surveyTime(x)).slice(0, 20);
    const surveyDirty = () => {
        const s = state();
        return s?.v === 2 ? read(SURVEY, []).filter(r => !(s.surveySynced || []).includes(surveyId(r))) : [];
    };
    const clearPending = () => { const s = state(); return !!s && (s.clearedAt || 0) > (s.clearedSynced || 0); };

    function redrawSurvey() {
        if (!surveyData) return;
        openSurveyId = getDraft()?.id || null;
        renderSurveyList();
        renderSurveyHistory();
    }

    async function syncSurvey(uid) {
        const ref = F.doc(db, "users", uid, "data", "survey");
        const remote = await limit(F.runTransaction(db, async tx => {
            const old = (await tx.get(ref)).data() || {};
            const clearedAt = Math.max(old.clearedAt || 0, state()?.clearedAt || 0);
            const results = mergeSurvey(old.results || [], read(SURVEY, []), clearedAt);
            const next = { results, clearedAt };
            if (JSON.stringify(results) !== JSON.stringify(old.results || []) || clearedAt !== (old.clearedAt || 0)) tx.set(ref, next);
            return next;
        }));
        const now = state();
        if (!now || now.uid !== uid) return false;
        const clearedAt = Math.max(remote.clearedAt, now.clearedAt || 0);
        const before = read(SURVEY, []), list = mergeSurvey(remote.results, before, clearedAt);
        write(SURVEY, list);
        write(STATE, { ...now, clearedAt, clearedSynced: remote.clearedAt, surveySynced: remote.results.map(surveyId) });
        if (list.map(surveyId).join() !== before.map(surveyId).join()) redrawSurvey();
        return !surveyDirty().length && !clearPending();
    }

    let queue = Promise.resolve(), deleting = false;
    function sync() { // trả về true nếu mọi thứ đã lên tài khoản
        return queue = queue.then(async () => {
            const s = state(), uid = auth.currentUser?.uid;
            if (!s || s.uid !== uid || deleting) return false;
            try {
                // Tài khoản đã bị xóa từ máy khác: không đẩy dữ liệu lên lại
                if (s.v === 2 && !(await limit(F.getDocFromServer(F.doc(db, "users", uid)))).exists()) {
                    wipe(false);
                    await auth.signOut();
                    return false;
                }
                stamp();
                const snap = await limit(F.getDocsFromServer(F.collection(db, "users", uid, "practice")));
                const remote = {};
                snap.forEach(d => Object.assign(remote, d.data().records));
                const now = state();
                if (!now || now.uid !== uid) return false;
                // Từ đây đến lúc ghi không có await, nên không đè lên buổi vừa lưu
                const merged = new Map(read(KEY, []).map(r => [String(r.id), r]));
                Object.entries(remote).forEach(([id, r]) => {
                    const mine = merged.get(id);
                    const mineWins = mine && now.synced[id] !== mark(mine) && (mine.updatedAt || 0) >= (r.updatedAt || 0);
                    if (!mineWins) { merged.set(id, r); now.synced[id] = mark(r); }
                });
                const list = [...merged.values()].sort((a, b) => a.id - b.id);
                const changed = JSON.stringify(list) !== JSON.stringify(read(KEY, []));
                write(KEY, list); write(STATE, now);
                if (changed) redraw();

                const years = {};
                dirty().forEach(r => (years[new Date(r.isoDate || r.id).getUTCFullYear()] ||= {})[r.id] = r);
                for (const [year, records] of Object.entries(years)) {
                    await limit(F.setDoc(F.doc(db, "users", uid, "practice", year), { records }, { merge: true }));
                    const latest = state();
                    if (!latest || latest.uid !== uid) return false;
                    Object.values(records).forEach(r => latest.synced[r.id] = mark(r));
                    write(STATE, latest);
                }
                if (state()?.v !== 2) return dirty().length === 0;
                return (await syncSurvey(uid)) && dirty().length === 0;
            } catch (e) { console.warn("Chưa đồng bộ được:", e); return false; }
        });
    }

    // Đưa máy về trạng thái chưa đăng nhập
    function wipe(keepPending) {
        const s = state();
        if (!s) return;
        if (keepPending) {
            const pending = dirty();
            if (pending.length) write(pendingKey(s.uid), union(read(pendingKey(s.uid), []), pending));
            if (surveyDirty().length || clearPending()) write(pendingSurveyKey(s.uid), { results: surveyDirty(), clearedAt: s.clearedAt || 0 });
        }
        write(KEY, read(ANON, []));
        localStorage.removeItem(ANON);
        localStorage.removeItem(STATE);
        redraw();
        if (s.v === 2) { // chỉ xóa khảo sát khi nó đã thuộc về tài khoản
            const anon = read(ANON_SURVEY, {});
            write(SURVEY, anon.results || []);
            anon.draft ? write(DRAFT, anon.draft) : localStorage.removeItem(DRAFT);
            localStorage.removeItem(ANON_SURVEY);
            document.getElementById("survey-result-box")?.classList.add("hidden");
            redrawSurvey();
        }
    }

    // Màn hình xin đồng ý (một lần cho mỗi tài khoản) và hỏi gộp dữ liệu ẩn danh
    function ask(needConsent, sessions, surveys) {
        const items = [sessions && `${sessions} buổi tập`, surveys && `${surveys} kết quả khảo sát`].filter(Boolean).join(" và ");
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "modal-overlay zen-modal auth-overlay";
            overlay.innerHTML = `<div class="modal-content auth-box" role="dialog" aria-modal="true">
                <h3 class="modal-title">${needConsent ? "Đồng bộ dữ liệu của bạn" : "Đưa vào tài khoản?"}</h3>
                ${needConsent ? `<p class="auth-note">App sẽ lưu trên Google Firebase (máy chủ ngoài Việt Nam): email, tên, thông tin lịch sử các buổi thiền, và các lần khảo sát về tâm trí của bạn. Mục đích: có thể xem thông tin trên nhiều thiết bị được bạn đăng nhập.</p>
                <label class="auth-consent"><input type="checkbox" data-agree> <span>Tôi đồng ý.</span></label>` : ""}
                ${items ? `<label class="auth-consent"><input type="checkbox" data-merge checked> <span>Đưa ${items} đang có trên máy này vào tài khoản. Bỏ chọn nếu không phải của bạn.</span></label>` : ""}
                <a class="auth-link" href="privacy.html" target="_blank" rel="noopener">Thông báo quyền riêng tư</a>
                <p class="auth-msg" role="alert"></p>
                <button type="button" class="zen-btn" data-ok>Tiếp tục</button>
                <button type="button" class="auth-close" data-no>Để sau và đăng xuất</button></div>`;
            const $ = q => overlay.querySelector(q);
            const done = value => { overlay.remove(); resolve(value); };
            $("[data-no]").onclick = () => done(null);
            $("[data-ok]").onclick = () => {
                if (needConsent && !$("[data-agree]").checked) return $(".auth-msg").textContent = "Hãy đánh dấu đồng ý để tiếp tục.";
                done({ merge: !!$("[data-merge]")?.checked });
            };
            document.body.appendChild(overlay);
        });
    }

    let starting = null;
    async function begin(user) {
        if (state() && state().uid !== user.uid) wipe(true);
        if (!user.emailVerified) return;
        const s = state();
        if (s?.v === 2) return sync();
        try {
            await user.getIdToken(true);
            const profile = F.doc(db, "users", user.uid);
            const needConsent = (await limit(F.getDocFromServer(profile))).data()?.consentVersion !== 2;
            const sessions = s ? 0 : read(KEY, []).length, surveys = read(SURVEY, []).length;
            const answer = needConsent || sessions || surveys ? await ask(needConsent, sessions, surveys) : { merge: false };
            if (!answer) return auth.signOut();
            if (auth.currentUser?.uid !== user.uid) return;
            if (needConsent) await limit(F.setDoc(profile, { consentAt: Date.now(), consentVersion: 2 }, { merge: true }));

            if (!s) {
                const pending = read(pendingKey(user.uid), []);
                if (!answer.merge) write(ANON, read(KEY, []));
                write(KEY, union(answer.merge ? read(KEY, []) : [], pending));
                localStorage.removeItem(pendingKey(user.uid));
            }
            const local = read(SURVEY, []), pending = read(pendingSurveyKey(user.uid), {});
            if (!answer.merge) {
                write(ANON_SURVEY, { results: local, draft: read(DRAFT, null) });
                localStorage.removeItem(DRAFT);
            }
            const mine = answer.merge ? local.map(r => ({ ...r, addedAt: Date.now() })) : [];
            write(SURVEY, mergeSurvey(mine, pending.results || [], 0));
            write(STATE, { ...(s || { uid: user.uid, synced: {} }), v: 2, clearedAt: pending.clearedAt || 0 });
            localStorage.removeItem(pendingSurveyKey(user.uid));
            redraw();
            redrawSurvey();
            await sync();
        } catch (e) {
            console.warn(e);
            alert("Chưa bật được đồng bộ. Hãy kiểm tra mạng rồi tải lại trang.");
        }
    }
    const start = user => starting ||= begin(user).finally(() => starting = null);

    async function logout() {
        const signOut = () => { wipe(false); return auth.signOut(); }; // xóa trước để lost() không giữ lại
        if (!state()) return auth.signOut();
        const ok = await sync();
        const left = [dirty().length && `${dirty().length} buổi tập`, surveyDirty().length && `${surveyDirty().length} kết quả khảo sát`, clearPending() && "lệnh xóa khảo sát"].filter(Boolean).join(", ");
        zenModal("Đăng xuất?",
            ok ? "Lịch sử tập và khảo sát sẽ được xóa khỏi máy này. Dữ liệu vẫn lưu tài khoản và sẽ đồng bộ khi bạn đăng nhập lại. Hãy vào Lịch Sử, xuất file lưu lại nếu cần."
               : `Chưa đồng bộ được${left ? `: ${left}` : ""}. Đăng xuất bây giờ, phần chưa lưu sẽ mất. Muốn giữ, hãy bấm Hủy và thử lại khi có mạng.`,
            "Đăng xuất và xóa", () => signOut().catch(e => console.warn(e)), "Hủy", null, true);
    }

    // Xóa dữ liệu trên cloud và trên máy, trước khi xóa tài khoản
    async function erase(user) {
        deleting = true;
        try {
            await queue;
            if (user.emailVerified) {
                const batch = F.writeBatch(db);
                (await limit(F.getDocsFromServer(F.collection(db, "users", user.uid, "practice")))).forEach(d => batch.delete(d.ref));
                batch.delete(F.doc(db, "users", user.uid, "data", "survey"));
                batch.delete(F.doc(db, "users", user.uid));
                await limit(batch.commit());
            }
            if (state()?.uid === user.uid) wipe(false);
            localStorage.removeItem(pendingKey(user.uid));
            localStorage.removeItem(pendingSurveyKey(user.uid));
        } finally { deleting = false; }
    }

    let timer;
    window.addEventListener("zen-history-changed", () => { stamp(); clearTimeout(timer); timer = setTimeout(sync, 1000); });
    window.addEventListener("zen-survey-changed", sync);
    window.addEventListener("zen-survey-cleared", () => {
        const s = state();
        if (s?.v === 2) { write(STATE, { ...s, clearedAt: Date.now() }); sync(); }
    });
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });

    return { start, logout, erase, lost: () => wipe(true) };
};
