// Global Data Cache for Quotes and Articles
let siteData = null;
// Audio context synthetic oscillator cues for Box Breathing
let audioCtx = null;
let breatheInterval = null;
let totalTimeRemaining = 0;
let totalTimerInterval = null;
let cycleTicks = 0; 
let isPracticing = false;
// Khai báo Audio Voice-over
const voiceStart = new Audio('voice/1_chao_ban_hay_ngoi_thang_lung_tha_long.mp3');
const voiceTransition = new Audio('voice/2_bay_gio_hay_buong_long_su_kiem_soat.mp3');
const voiceEnd = new Audio('voice/3_bai_thuc_tap_da_hoan_tat.mp3');

// TỪ ĐIỂN QUY ƯỚC NHÓM LỢI ÍCH (Để phân loại và tô màu)
// === CẤU HÌNH DATA GỐC CHO HỆ THỐNG LỢI ÍCH (SINGLE SOURCE OF TRUTH) ===
const BENEFITS_CONFIG = [
    {
        categoryTitle: "Tâm trí & Cảm xúc", 
        items: [
            { value: "Nhẹ nhõm & Buông xả", label: "🍃 Nhẹ nhõm & Buông xả", groupClass: "emotional" },
            { value: "Tâm trí sáng tỏ", label: "☀️ Tâm trí sáng tỏ", groupClass: "emotional" },
            { value: "Tươi mới & Tỉnh thức", label: "✨ Tươi mới & Tỉnh thức", groupClass: "emotional" },
            { value: "Tái tạo năng lượng", label: "💪 Tái tạo năng lượng", groupClass: "emotional" }
        ]
    },
    {
        categoryTitle: "Thể chất",
        items: [
            { value: "Nhịp tim hơi thở bình ổn", label: "💗 Nhịp tim hơi thở bình ổn", groupClass: "physical" },
            { value: "Cơ thể thư thái", label: "🧘 Cơ thể thư thái", groupClass: "physical" },
            { value: "Giảm cơn đau mỏi", label: "🫧 Giảm cơn đau mỏi", groupClass: "physical" },
            { value: "Phục hồi thể lực", label: "🏃‍♂️ Phục hồi thể lực", groupClass: "physical" }
        ]
    },
    {
        categoryTitle: "Năng lực & Nhận thức",
        items: [
            { value: "Tập trung tư duy sâu", label: "🎯 Tập trung tư duy sâu", groupClass: "core" },
            { value: "Định tâm vững chãi", label: "⛰️ Định tâm vững chãi", groupClass: "core" },
            { value: "Khơi sáng trực giác", label: "💡 Khơi sáng trực giác", groupClass: "core" },
            { value: "Chánh niệm, trọn vẹn hiện tại", label: "💠 Chánh niệm, trọn vẹn hiện tại", groupClass: "core" }
        ]
    }
];

// Tự động sinh ra bộ từ điển tra cứu màu sắc (Không cần viết lại BENEFIT_GROUPS thủ công nữa)
const BENEFIT_COLOR_MAP = {};
BENEFITS_CONFIG.forEach(category => {
    category.items.forEach(item => {
        BENEFIT_COLOR_MAP[item.value] = item.groupClass;
    });
});

// Hàm tự động sinh các nút bấm benefit vào Modal kết thúc thiền
function renderBenefitChipsUI() {
    const container = document.getElementById('benefit-chips');
    if (!container) return;
    
    let htmlContent = '';
    
    BENEFITS_CONFIG.forEach(category => {
        // 1. In ra Tiêu đề nhóm (Nhỏ, in hoa, màu xám thanh lịch)
        htmlContent += `
            <div style="width: 100%; text-align: center; margin-top: 10px; margin-bottom: 6px; position: relative;">
                <span style="background: #fdfaf6; padding: 0 10px; font-size: 11px; font-weight: 600; color: #aaa; text-transform: uppercase; letter-spacing: 0.5px; position: relative; z-index: 1;">
                    ${category.categoryTitle}
                </span>
                <div style="position: absolute; top: 50%; left: 10%; right: 10%; height: 1px; background: #eaeaea; z-index: 0;"></div>
            </div>
        `;
        
        // 2. Bọc các nút của nhóm này vào một flexbox để nó hiển thị sát nhau
        htmlContent += `<div class="chip-group-container">`;
        
        category.items.forEach(item => {
            htmlContent += `<button class="chip" data-value="${item.value}">${item.value}</button>`;
        });
        
        htmlContent += `</div>`; // Đóng flexbox của nhóm
    });
    
    container.innerHTML = htmlContent;
}

// Biến lưu trữ ID của Practice History record đang được Edit (nếu có)
let editingRecordId = null;

// Initialize when DOM content is fully loaded
document.addEventListener("DOMContentLoaded", () => {
    fetchSiteData();
    renderPracticeHistory();
    renderBenefitChipsUI(); // Vẽ UI cho các nút chọn giá trị đạt được sau khi thiền
    renderDashboard(); // Gọi hàm tính toán Dashboard
    renderSurveyHistory();

    // THÊM ĐOẠN NÀY: Tự động khôi phục lại Tab đang đứng trước khi Refresh
    const savedActiveTab = localStorage.getItem('activeTab');
    if (savedActiveTab) {
        // Tìm nút bấm tab tương ứng và giả lập cú click chuột để kích hoạt nó
        switchTab(parseInt(savedActiveTab));
    }

    // Tự động cập nhật nhãn số giây của thanh tiến trình 
    const paceSelect = document.getElementById("breath-pace");
    if (paceSelect) {
        updatePaceLabels(parseInt(paceSelect.value));
        paceSelect.addEventListener("change", (e) => {
            updatePaceLabels(parseInt(e.target.value));
        });
    }

    // THÊM MỚI: Tự động cập nhật số phút hiển thị khi đổi thời lượng bài tập
    const durationSelect = document.getElementById("practice-duration");
    if (durationSelect) {
        // Cập nhật ngay lần đầu tải trang để chắc chắn đồng bộ
        updateTimerDisplay(parseInt(durationSelect.value)); 
        
        // Cập nhật mỗi khi user thay đổi option
        durationSelect.addEventListener("change", (e) => {
            if (!isPracticing) { // Chỉ update khi đang không thiền
                updateTimerDisplay(parseInt(e.target.value));
            }
        });
    }
});

// Hàm hỗ trợ cập nhật text hiển thị trên các thanh trạng thái dưới hình tròn
function updatePaceLabels(pace) {
    document.getElementById("phase-hit").innerText = `Hít vào (${pace}s)`;
    document.getElementById("phase-giu1").innerText = `Giữ hơi (${pace}s)`;
    document.getElementById("phase-tho").innerText = `Thở ra (${pace}s)`;
    document.getElementById("phase-giu2").innerText = `Nghỉ (${pace}s)`;
}

// Fetch Data from JSON safely
async function fetchSiteData() {
    try {
        const response = await fetch('data.json');
        siteData = await response.json();
        
        // Initial random selection
        loadRandomQuote();
        loadRandomArticle();
        renderGuidedTrackOptions();
    } catch (error) {
        console.error("Error loading data.json file asset:", error);
    }
}

// Select a random life quote
function loadRandomQuote() {
    if (!siteData || !siteData.quotes.length) return;
    const randomIndex = Math.floor(Math.random() * siteData.quotes.length);
    const element = document.getElementById("daily-quote");
    element.classList.remove("animate-fade");
    void element.offsetWidth; // Trigger reflow to restart animation
    element.innerText = siteData.quotes[randomIndex];
    element.classList.add("animate-fade");
}

let isFirstLoad = true;
let currentArticleIndex = -1;
// Select a random article (hoặc đúng bài được chọn từ Thư viện)
function loadRandomArticle(pickedIndex) {
    if (!siteData || !siteData.articles.length) return;
    const randomIndex = Number.isInteger(pickedIndex) ? pickedIndex : Math.floor(Math.random() * siteData.articles.length);
    const article = siteData.articles[randomIndex];
    currentArticleIndex = randomIndex;
    
    const container = document.getElementById("featured-article-container");
    container.classList.remove("animate-fade");
    void container.offsetWidth; // Trigger reflow ổn định animation

    // LẬP TRÌNH PHÒNG THỦ: Kiểm tra kiểu dữ liệu của content
    let contentParagraphs = "";
    
    if (Array.isArray(article.content)) {
        // Nếu đúng là Mảng: Tiến hành lặp map() như bình thường
        contentParagraphs = article.content.map(para => {
            return `<p class="article-para" style="margin-bottom: 12px; line-height: 1.6;">${para}</p>`;
        }).join('');
    } else if (typeof article.content === "string") {
        // Nếu lỡ là Chuỗi thường: Tự động bọc vào 1 thẻ <p> duy nhất, không để app bị crash
        contentParagraphs = `<p class="article-para" style="margin-bottom: 12px; line-height: 1.6;">${article.content}</p>`;
    }

    container.innerHTML = `
        <div class="article-img-box" style="background-image: url('${article.image || ''}')"></div>
        <div class="article-body">
            <span class="article-tag">${article.category}</span>
            <h3 class="article-title" style="margin-top: 8px; margin-bottom: 5px;">${article.title}</h3>
            
            ${article.source ? `<p class="article-source" style="font-size: 13px; color: #6a8276; font-style: italic; margin-bottom: 15px;">
                Nguồn: ${article.source}
            </p>` : ''}

            <p class="article-para summary-box" style="font-weight: 600; color: #2c4a3e; margin-bottom: 15px; border-left: 3px solid #2c4a3e; padding-left: 10px;">
                ${article.summary}
            </p>
            
            <div class="article-content-main">
                ${contentParagraphs}
            </div>

            <div class="text-center" style="margin-top: 30px;">
                <button class="btn-primary" onclick="loadRandomArticle()">Đọc bài viết khác</button>
            </div>
        </div>
    `;
    container.classList.add("animate-fade");

    // 🔥 HÀNH ĐỘNG MỚI: TỰ ĐỘNG CUỘN MÀN HÌNH LÊN ĐẦU BÀI VIẾT
    if (!isFirstLoad) {
        // Tùy vào anh đang dùng window.scrollTo hay scrollIntoView, 
        // cứ đưa đoạn code cuộn màn hình cũ vào bên trong ngoặc nhọn này.
        container.closest('.article-frame').scrollIntoView({ 
            behavior: 'smooth', 
            block: 'start'      
        });
    }
    // Đánh dấu là đã tải xong lần đầu
    isFirstLoad = false;
}

// === THƯ VIỆN THIỀN TẬP: DANH MỤC BÀI VIẾT ===
// Bỏ dấu tiếng Việt để gõ "thien" vẫn tìm ra "Thiền"
function plainText(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function renderArticleLibrary() {
    if (!siteData) return;
    const keyword = plainText(document.getElementById('library-search').value.trim());
    const list = document.getElementById('library-list');
    list.innerHTML = '';

    siteData.articles.forEach((article, index) => {
        if (!plainText(article.title).includes(keyword)) return;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'library-item' + (index === currentArticleIndex ? ' reading' : '');
        item.innerHTML = `<span class="library-item-title">${article.title}</span>
            <span class="library-item-meta">${article.category}${index === currentArticleIndex ? ' (đang đọc)' : ''}</span>`;
        item.onclick = () => {
            closeArticleLibrary();
            loadRandomArticle(index);
        };
        list.appendChild(item);
    });

    if (!list.children.length) list.innerHTML = '<p class="library-empty">Không có bài nào khớp. Thử từ khóa ngắn hơn.</p>';
}

function openArticleLibrary() {
    document.getElementById('library-search').value = '';
    renderArticleLibrary();
    document.getElementById('library-modal').classList.remove('hidden');
    document.getElementById('library-list').scrollTop = 0;
}

function closeArticleLibrary() {
    document.getElementById('library-modal').classList.add('hidden');
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeArticleLibrary();
});

// Tab switcher handler
function switchTab(tabIndex) {
    stopSoundPreview();
    const buttons = document.querySelectorAll(".tab-button");
    buttons.forEach((btn, idx) => {
        if(idx + 1 === tabIndex) btn.classList.add("active");
        else btn.classList.remove("active");
    });

    const contents = document.querySelectorAll(".tab-content");
    contents.forEach((block, idx) => {
        if(idx + 1 === tabIndex) block.classList.add("active-content");
        else block.classList.remove("active-content");
    });

    if (tabIndex !== 2 && isPracticing) {
        togglePractice();
    }
    if (tabIndex === 3) renderRecap();
    // THÊM DÒNG NÀY: Ghi nhớ Tab hiện tại đang mở
    localStorage.setItem('activeTab', tabIndex);
    window.scrollTo({ top: 0, behavior: 'auto' });
}

/* ==========================================================================
   TAB 2: BOX BREATHING ENGINE WITH AUDIO BACKGROUND & DYNAMIC PACE
   ========================================================================== */
// === LOGIC CHUYỂN ĐỔI CHẾ ĐỘ THIỀN (TĨNH LẶNG <-> HƯỚNG DẪN) ===
document.addEventListener("DOMContentLoaded", () => {
    const modeSilentBtn = document.getElementById('mode-silent');
    const modeGuidedBtn = document.getElementById('mode-guided');
    const settingsSilent = document.getElementById('settings-silent');
    const settingsGuided = document.getElementById('settings-guided');
    const pacingBars = document.getElementById("pacing-bars-container");
    const audioHint = document.getElementById("audio-hint");
    const circleText = document.getElementById("circle-text-label");

    if (modeSilentBtn && modeGuidedBtn) {
        // --- KHI CHỌN THIỀN TĨNH LẶNG ---
        modeSilentBtn.addEventListener('click', () => {
            if (isPracticing) return; // Khóa không cho đổi khi đang thiền

            modeSilentBtn.classList.add('active');
            modeSilentBtn.style.background = '#fff';
            modeSilentBtn.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
            modeSilentBtn.style.color = '#2c4a3e';

            modeGuidedBtn.classList.remove('active');
            modeGuidedBtn.style.background = 'transparent';
            modeGuidedBtn.style.boxShadow = 'none';
            modeGuidedBtn.style.color = '#888';

            settingsSilent.style.display = 'block';
            settingsGuided.style.display = 'none';

            // PHỤC HỒI UI BÊN PHẢI
            if (pacingBars) pacingBars.style.display = "grid"; // Hiện lại thanh thở
            if (audioHint) audioHint.style.display = "block"; // Hiện lại lưu ý
            if (circleText) circleText.innerText = "Hơi thở";

            // Lấy lại số phút của thẻ chọn Thời lượng để đắp lên đồng hồ
            const durationSelect = document.getElementById("practice-duration");
            if (durationSelect) updateTimerDisplay(parseInt(durationSelect.value));
        });

        // --- KHI CHỌN THIỀN CHỈ DẪN ---
        modeGuidedBtn.addEventListener('click', () => {
            if (isPracticing) return; // Khóa không cho đổi khi đang thiền

            modeGuidedBtn.classList.add('active');
            modeGuidedBtn.style.background = '#fff';
            modeGuidedBtn.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
            modeGuidedBtn.style.color = '#2c4a3e';

            modeSilentBtn.classList.remove('active');
            modeSilentBtn.style.background = 'transparent';
            modeSilentBtn.style.boxShadow = 'none';
            modeSilentBtn.style.color = '#888';

            settingsGuided.style.display = 'block';
            settingsSilent.style.display = 'none';

            // DỌN DẸP UI BÊN PHẢI (CHUẨN BỊ CHO THIỀN CHỈ DẪN)
            if (pacingBars) pacingBars.style.display = "none"; // Ẩn hoàn toàn thanh thở
            if (audioHint) audioHint.style.display = "none"; // Ẩn lưu ý
            if (circleText) circleText.innerText = "Tâm An";

            // Lấy số phút của bài MP3 đang chọn đắp lên đồng hồ
            const trackSelect = document.getElementById("guided-track-select");
            if (siteData && siteData.guided_meditations && trackSelect) {
                const track = siteData.guided_meditations[trackSelect.value];
                if (track) updateTimerDisplay(track.durationMinutes * 60);
            }
        });
    }
});

function initAudioContext() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

// Hàm tạo danh sách <option> cho thẻ Select
function renderGuidedTrackOptions() {
    if (!siteData || !siteData.guided_meditations) return;
    
    const select = document.getElementById("guided-track-select");
    if (!select) return;
    
    let html = "";
    siteData.guided_meditations.forEach((track, index) => {
        // Nới rộng giới hạn ký tự vì đã bỏ phần tên tác giả
        const MAX_LENGTH = 45; 
        let shortTitle = track.title;
        if (shortTitle.length > MAX_LENGTH) {
            shortTitle = shortTitle.substring(0, MAX_LENGTH).trim() + "...";
        }

        // Cập nhật format mới: Chỉ hiện <Title> (<Duration>)
        html += `<option value="${index}">${shortTitle} - ${track.durationMinutes} phút</option>`;
    });
    select.innerHTML = html;
    
    // Khởi tạo hiển thị thông tin cho bài đầu tiên
    updateGuidedTrackInfo(0);
    
    // Lắng nghe mỗi khi user chọn bài khác thì đổi thông tin bên dưới
    select.addEventListener("change", (e) => {
        updateGuidedTrackInfo(e.target.value);
    });
}

// Hàm cập nhật chữ trong khối thông tin Bài thiền
function updateGuidedTrackInfo(index) {
    if (!siteData || !siteData.guided_meditations) return;
    const track = siteData.guided_meditations[index];
    if (!track) return;
    
    document.getElementById("guided-info-title").innerText = track.title;
    document.getElementById("guided-info-author").innerText = `Hướng dẫn: ${track.author}`;
    document.getElementById("guided-info-duration").innerText = `Thời lượng: ${track.durationMinutes} phút`;
    document.getElementById("guided-info-desc").innerText = track.desc;

    // Kích hoạt đổi số phút trên mặt đồng hồ lớn
    const modeGuidedBtn = document.getElementById('mode-guided');
    // Chỉ nhảy đồng hồ nếu chưa bấm Bắt đầu VÀ đang đứng ở chế độ Thiền Chỉ Dẫn
    if (!isPracticing && modeGuidedBtn && modeGuidedBtn.classList.contains('active')) {
        updateTimerDisplay(track.durationMinutes * 60);
    }
}

// PHẦN CẬP NHẬT TĂNG ÂM LƯỢNG TIẾNG BEEP CHUYỂN PHA
function playPhaseSound(frequency, duration, type = 'sine') {
    if (!audioCtx) return;
    try {
        let osc = audioCtx.createOscillator();
        let gainNode = audioCtx.createGain();
        
        osc.type = type;
        osc.frequency.value = frequency;
        
        // Đã tăng từ 0.12 lên 0.5 giúp âm thanh hiệu lệnh nghe rõ ràng, sắc nét hơn
        gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
        
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
        console.log("Audio cue muted.");
    }
}

// Thêm biến global để theo dõi thời gian đã trôi qua
let elapsedTime = 0; 
let actualCompletedMinutes = 0; // THÊM DÒNG NÀY: Lưu số phút thực tế đã hoàn thành
let sessionStartTime = null; // THÊM DÒNG NÀY: Lưu thời điểm bắt đầu thiền
const BREATHING_DURATION = 120; // 2 phút (120 giây)

function togglePractice() {
    initAudioContext();
    const startBtn = document.getElementById("btn-start-practice");
    const durationSelect = document.getElementById("practice-duration");
    const paceSelect = document.getElementById("breath-pace");
    const audioSelect = document.getElementById("bg-music");
    const bgPlayer = document.getElementById("audio-bg-player");

    const phaseBadge = document.getElementById("phase-indicator");
    const pacingBars = document.getElementById("pacing-bars-container");
    const audioHint = document.getElementById("audio-hint");
    const trackSelect = document.getElementById("guided-track-select");

    // KIỂM TRA XEM NGƯỜI DÙNG ĐANG Ở TAB NÀO
    const modeGuidedBtn = document.getElementById('mode-guided');
    const isGuidedMode = modeGuidedBtn && modeGuidedBtn.classList.contains('active');

    if (isPracticing) {
        // ==========================================
        // CƠ CHẾ DỪNG THIỀN (DÙNG CHUNG CHO CẢ 2 CHẾ ĐỘ)
        // ==========================================
        clearInterval(breatheInterval);
        clearInterval(totalTimerInterval);
        clearTimeout(transitionTimeout);
        elapsedTime = computeElapsed();
        timerPaused = false;
        isPracticing = false;
        document.body.classList.remove("practicing");

        // --- BƯỚC 4: TÍNH TOÁN THỜI GIAN THỰC TẾ ---
        actualCompletedMinutes = Math.floor(elapsedTime / 60);
        const isFinishedNaturally = (totalTimeRemaining <= 0);

        voiceStart.pause(); voiceStart.currentTime = 0;
        voiceTransition.pause(); voiceTransition.currentTime = 0;
        voiceEnd.pause(); voiceEnd.currentTime = 0;

        startBtn.innerText = "Bắt Đầu Thiền";
        startBtn.classList.remove("active-stop");

        resetBreathingVisuals();

        // Khôi phục lại mặt đồng hồ tùy theo chế độ
        if (isGuidedMode && trackSelect && siteData) {
            const track = siteData.guided_meditations[trackSelect.value];
            updateTimerDisplay(track.durationMinutes * 60);
        } else {
            updateTimerDisplay(parseInt(durationSelect.value));
        }

        phaseBadge.classList.add("hidden");
        pacingBars.classList.remove("fade-out");
        audioHint.classList.remove("fade-out");
        document.getElementById("circle-text-label").innerText = "Hơi thở";

        // Mở khóa lại các nút chọn
        if(paceSelect) paceSelect.disabled = false;
        if(durationSelect) durationSelect.disabled = false;
        if(trackSelect) trackSelect.disabled = false;

        if (bgPlayer) {
            bgPlayer.pause();
            bgPlayer.currentTime = 0;
        }

        // --- BƯỚC 4: KÍCH HOẠT MODAL NẾU DỪNG SỚM (> 2 PHÚT) ---
        if (!isFinishedNaturally) {
            if (elapsedTime >= 120) showCompletionModal();
            else closeFocus();
        }
    } else {
        // ==========================================
        // CƠ CHẾ BẮT ĐẦU
        // ==========================================
        isPracticing = true;
        elapsedTime = 0;
        clockStart = 0;
        stopSoundPreview();
        document.getElementById("screen-off-hint").classList.remove("fade-out");
        document.body.classList.add("practicing");
        sessionStartTime = new Date(); // THÊM DÒNG NÀY: Chốt giờ bắt đầu

        startBtn.innerText = "Dừng lại";
        startBtn.classList.add("active-stop");

        // Khóa các nút chọn để không bị lỗi click nhầm lúc đang thiền
        if(paceSelect) paceSelect.disabled = true;
        if(durationSelect) durationSelect.disabled = true;
        if(trackSelect) trackSelect.disabled = true;

        // PHÂN LUỒNG LOGIC: TĨNH LẶNG HAY HƯỚNG DẪN?
        if (isGuidedMode && trackSelect && siteData) {
            // --- NGÃ RẼ 1: THIỀN THEO HƯỚNG DẪN (GUIDED) ---
            const track = siteData.guided_meditations[trackSelect.value];
            totalTimeRemaining = track.durationMinutes * 60;
            updateTimerDisplay(totalTimeRemaining);

            phaseBadge.classList.remove("hidden");
            phaseBadge.innerText = `Đang phát: ${track.title}`;

            document.getElementById("breath-status").innerHTML = "<b>Hãy nhắm mắt và thả lỏng...</b>";
            document.getElementById("circle-text-label").innerText = "Tâm An";

            // Chuyển hình tròn sang trạng thái mờ dịu
            const node = document.getElementById("breath-node");
            node.className = "breathing-circle is-ambient";

            // Ẩn thanh nhịp thở và câu nhắc nhở
            pacingBars.classList.add("fade-out");
            audioHint.classList.add("fade-out");

            // Nạp file MP3 và phát
            if (bgPlayer) {
                bgPlayer.src = track.src;
                bgPlayer.volume = 1.0;
                bgPlayer.loop = false; // Phát 1 lần, không lặp lại
                bgPlayer.play().catch(err => console.log("Audio play blocked:", err));
            }

            // Chạy đồng hồ đếm ngược trực tiếp
            startClock(track.durationMinutes * 60, () => {
                if (totalTimeRemaining <= 0) {
                    togglePractice();
                    playPhaseSound(528, 2.5, 'sine'); // Báo chuông kết thúc nhẹ nhàng
                    showCompletionModal(); // Lưu ngay khi hết giờ
                }
            });

        } else {
            // --- NGÃ RẼ 2: THIỀN TĨNH LẶNG (SILENT - CODE CŨ CỦA ANH) ---
            const chosenPace = parseInt(paceSelect.value) || 4;
            const totalCycleSeconds = chosenPace * 4;

            totalTimeRemaining = parseInt(durationSelect.value);
            updateTimerDisplay(totalTimeRemaining);

            phaseBadge.classList.remove("hidden");
            phaseBadge.innerText = "Giai đoạn 1: Luyện Thở (2 Phút)";

            if (bgPlayer && audioSelect && audioSelect.value !== "nature") {
                bgPlayer.src = audioSelect.value;
                bgPlayer.volume = 0.8;
                bgPlayer.loop = true;
                bgPlayer.play().catch(err => console.log("Audio play blocked:", err));
            }

            document.getElementById("breath-status").innerHTML = "<b>Đang lắng nghe hướng dẫn...</b>";

            playPhaseSound(432, 2.5, 'sine');
            setTimeout(() => {
                if (!isPracticing) return;

                voiceStart.currentTime = 0;
                let playPromise = voiceStart.play();

                if (playPromise !== undefined) {
                    playPromise.then(() => {
                        voiceStart.onended = () => {
                            if (isPracticing) startBreathingEngine(chosenPace, totalCycleSeconds);
                        };
                    }).catch(error => {
                        console.log("Bỏ qua Voice, chạy thẳng đếm nhịp");
                        if (isPracticing) startBreathingEngine(chosenPace, totalCycleSeconds);
                    });
                }
            }, 2000);
        }
    }
}

// HÀM MỚI: Khởi động bộ đếm nhịp thở và đồng hồ (Chỉ chạy khi Voice đã đọc xong)
function startBreathingEngine(chosenPace, totalCycleSeconds) {
    cycleTicks = 0;
    executeFixedBreathingStep(chosenPace);

    breatheInterval = setInterval(() => {
        cycleTicks = (cycleTicks + 1) % totalCycleSeconds;
        executeFixedBreathingStep(chosenPace);
    }, 1000);

    let transitioned = false;
    startClock(totalTimeRemaining, () => {
        // Chuyển giao sang pha Thiền định
        if (!transitioned && elapsedTime >= BREATHING_DURATION && totalTimeRemaining > 0) {
            transitioned = true;
            transitionToMeditation();
        }

        // KẾT THÚC BÀI TẬP
        if (totalTimeRemaining <= 0) {
            togglePractice();
            playPhaseSound(528, 2.5, 'sine');
            finishWithVoice();
        }
    });
}

// HÀM: Xử lý khoảnh khắc chuyển giao và bắt đầu Giai đoạn 2
function transitionToMeditation() {
    // 1. Dừng ngay bộ đếm nhịp thở hộp
    clearInterval(breatheInterval);
    
    // 2. Phát MỘT tiếng chuông duy nhất và chờ 2 giây để phát giọng nói
    playPhaseSound(432, 2.5, 'sine');
    pauseClock();
    transitionTimeout = setTimeout(() => {
        playThen(voiceTransition, 100000, resumeClock);
    }, 2000);
    
    // 3. Cập nhật UI sang Giai đoạn Chuyển giao -> Thiền định
    const phaseBadge = document.getElementById("phase-indicator");
    phaseBadge.innerText = "Giai đoạn 2: Thiền Định Chánh Niệm";
    
    document.getElementById("breath-status").innerHTML = "<b>Khoảnh Khắc Buông Xả...</b><br>Hãy để hơi thở diễn ra tự nhiên";
    document.getElementById("circle-text-label").innerText = "Tâm An";
    
    // 4. Đổi Vòng tròn sang trạng thái Zen
    const node = document.getElementById("breath-node");
    node.className = "breathing-circle zen-static";
    
    // 5. Ẩn thanh Pacing
    document.getElementById("pacing-bars-container").classList.add("fade-out");
    document.getElementById("audio-hint").classList.add("fade-out");
    document.getElementById("screen-off-hint").classList.add("fade-out");
}

function updateTimerDisplay(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    document.getElementById("timer-text").innerText = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function resetBreathingVisuals() {
    document.getElementById("breath-node").className = "breathing-circle";
    document.getElementById("breath-status").innerText = "Sẵn sàng";
    document.querySelectorAll(".pace-phase").forEach(p => p.classList.remove("active-phase"));
}

const BREATH_PHASES = [
    { text: "Hít vào", cls: "is-in",   tone: 784, bar: "phase-hit" },
    { text: "Giữ",     cls: "is-hold", tone: 659, bar: "phase-giu1" },
    { text: "Thở ra",  cls: "is-out",  tone: 523, bar: "phase-tho" },
    { text: "Nghỉ",    cls: "is-rest", tone: 440, bar: "phase-giu2" }
];

function executeFixedBreathingStep(pace) {
    const phase = BREATH_PHASES[Math.floor(cycleTicks / pace)];

    // Đầu mỗi nhịp: phát âm báo, đổi trạng thái vòng tròn và chấm nhịp
    if (cycleTicks % pace === 0) {
        const node = document.getElementById("breath-node");
        node.style.setProperty("--pace", `${pace}s`);
        node.className = `breathing-circle ${phase.cls}`;
        document.querySelectorAll(".pace-phase").forEach(p => p.classList.toggle("active-phase", p.id === phase.bar));
        document.getElementById("breath-status").innerText = "";
        playPhaseSound(phase.tone, 0.2);
    }

    document.getElementById("circle-text-label").innerText = `${phase.text} ${pace - (cycleTicks % pace)}`;
}

// --- HỆ THỐNG MODAL ĐÁNH GIÁ SAU THIỀN ---
let selectedBenefits = [];

function showCompletionModal(alreadySaved) {
    // 1. TỰ ĐỘNG LƯU NGAY (Đề phòng người dùng ngủ quên hoặc tắt ngang)
    if (!alreadySaved) saveMeditationSession([]);
    
    // 2. Lấy ID của chính phiên vừa lưu để chuyển sang chế độ "Ghi đè" (Edit). 
    // Nếu lát nữa user chọn Benefit và bấm "Lưu ghi nhận", hệ thống sẽ update record này thay vì tạo mới.
    let history = JSON.parse(localStorage.getItem('zenPracticeHistory')) || [];
    if (!alreadySaved && history.length > 0) {
        editingRecordId = history[history.length - 1].id;
    }

    // 3. Reset lại trạng thái các nút bấm (Bỏ chọn hết)
    selectedBenefits = [];
    document.querySelectorAll('.chip').forEach(chip => chip.classList.remove('active'));
    
    // 4. Hiển thị modal và khóa cuộn nền
    document.getElementById('completion-modal').classList.remove('hidden');
    document.body.classList.add('no-scroll'); 
    document.documentElement.classList.add('no-scroll');
}

// Bắt sự kiện chọn nhiều Chip (Multiple-click)
document.getElementById('benefit-chips').addEventListener('click', (e) => {
    if(e.target.classList.contains('chip')) {
        e.target.classList.toggle('active'); // Đổi màu
        const value = e.target.getAttribute('data-value');
        
        if(e.target.classList.contains('active')) {
            selectedBenefits.push(value); // Thêm vào danh sách
        } else {
            selectedBenefits = selectedBenefits.filter(b => b !== value); // Bỏ ra khỏi danh sách
        }
    }
});

// Cập nhật tại chỗ sau khi lưu / bỏ qua / nhập CSV (thay cho reload trang)
const completionTitle = document.querySelector('#completion-modal .modal-title').innerHTML;
const completionDesc = document.querySelector('#completion-modal .modal-desc').innerHTML;

function refreshAfterChange() {
    editingRecordId = null;
    selectedBenefits = [];
    closeFocus();
    document.getElementById('completion-modal').classList.add('hidden');
    document.querySelector('#completion-modal .modal-title').innerHTML = completionTitle;
    document.querySelector('#completion-modal .modal-desc').innerHTML = completionDesc;
    document.body.classList.remove('no-scroll'); document.documentElement.classList.remove('no-scroll');
    if (!isPracticing) resetPracticeScreen();
    renderPracticeHistory();
    renderDashboard();
}

// Trả màn hình thiền về trạng thái ban đầu cho buổi kế tiếp
function resetPracticeScreen() {
    resetBreathingVisuals();
    document.getElementById('audio-hint').classList.remove('fade-out');
    document.getElementById('pacing-bars-container').classList.remove('fade-out');
    const guided = document.getElementById('mode-guided').classList.contains('active');
    const track = guided && siteData && siteData.guided_meditations[document.getElementById('guided-track-select').value];
    updateTimerDisplay(track ? track.durationMinutes * 60 : parseInt(document.getElementById('practice-duration').value));
}

// Xử lý nút LƯU
document.getElementById('btn-save-modal').addEventListener('click', () => {
    saveMeditationSession(selectedBenefits);
    refreshAfterChange();
});

// Xử lý nút BỎ QUA
document.getElementById('btn-skip-modal').addEventListener('click', refreshAfterChange);

// ===== ĐỒNG HỒ: tính theo giờ thực, không lệch khi khóa màn hình =====
let clockStart = 0, clockTotal = 0, pausedMs = 0, pausedAt = 0;
let clockTick = null, lastDraftMinute = 0;

function computeElapsed() {
    if (!clockStart) return 0;
    const now = timerPaused ? pausedAt : Date.now();
    return Math.min(clockTotal, Math.floor((now - clockStart - pausedMs) / 1000));
}

function syncClock() {
    if (!isPracticing || !clockStart || timerPaused) return;
    elapsedTime = computeElapsed();
    totalTimeRemaining = clockTotal - elapsedTime;
    updateTimerDisplay(totalTimeRemaining);

    const minute = Math.floor(elapsedTime / 60);
    if (minute >= 2 && minute !== lastDraftMinute && totalTimeRemaining > 0) {
        lastDraftMinute = minute;
        saveDraft();
    }
    clockTick();
}

function startClock(total, onTick) {
    clockStart = Date.now();
    clockTotal = total;
    pausedMs = 0;
    lastDraftMinute = 0;
    clockTick = onTick;
    totalTimerInterval = setInterval(syncClock, 500);
}

function pauseClock() {
    pausedAt = Date.now();
    timerPaused = true;
}

function resumeClock() {
    if (!timerPaused) return;
    pausedMs += Math.min(Date.now() - pausedAt, 60000); // Lời dẫn không quá 60 giây
    timerPaused = false;
}

// ===== AUTO-SAVE: lưu nháp mỗi phút và khi rời trang (cùng 1 id, không trùng) =====
function saveDraft() {
    if (!isPracticing || !sessionStartTime) return;
    const seconds = computeElapsed();
    if (seconds < 120) return;
    actualCompletedMinutes = Math.floor(seconds / 60);
    editingRecordId = null;
    saveMeditationSession(["Kết thúc sớm (hệ thống lưu tự động)"]);
}

window.addEventListener('pagehide', saveDraft);
window.addEventListener('beforeunload', saveDraft);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveDraft();
    else syncClock();
});

// Hàm lưu trữ data vào Local Storage
function saveMeditationSession(benefits) {
    let practiceHistory = JSON.parse(localStorage.getItem('zenPracticeHistory')) || [];
    
    // --- LẤY TÊN BÀI THIỀN ---
    let currentTrackTitle = "Thiền Tĩnh Lặng";
    const modeGuidedBtn = document.getElementById('mode-guided');
    if (modeGuidedBtn && modeGuidedBtn.classList.contains('active')) {
        const trackSelect = document.getElementById("guided-track-select");
        if (siteData && siteData.guided_meditations && trackSelect) {
            const track = siteData.guided_meditations[trackSelect.value];
            if (track) currentTrackTitle = track.title;
        }
    }
    
    if (editingRecordId) {
        // TRƯỜNG HỢP 1: ĐANG EDIT RECORD CŨ
        const recordIndex = practiceHistory.findIndex(r => r.id === editingRecordId);
        if (recordIndex !== -1) {
            practiceHistory[recordIndex].benefits = benefits; 
        }
        editingRecordId = null; 
    } else {
        // TRƯỜNG HỢP 2: LƯU RECORD MỚI 
        const now = sessionStartTime || new Date();
        let finalDuration = (actualCompletedMinutes >= 2) ? actualCompletedMinutes : 2;
        
        const record = {
            id: now.getTime(), 
            isoDate: now.toISOString(), 
            displayDate: `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')} - ${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`,
            duration: finalDuration,
            trackTitle: currentTrackTitle, // THÊM DÒNG NÀY: Lưu tên bài
            benefits: benefits
        };
        // Đã có bản nháp cùng id thì ghi đè
        const draftIndex = practiceHistory.findIndex(r => r.id === record.id);
        if (draftIndex !== -1) practiceHistory[draftIndex] = record;
        else practiceHistory.push(record);
    }
    
    localStorage.setItem('zenPracticeHistory', JSON.stringify(practiceHistory));
    window.dispatchEvent(new Event('zen-history-changed'));
    renderPracticeHistory();
}

// HÀM HIỂN THỊ LỊCH SỬ THIỀN 
// Biến toàn cục để kiểm soát số lượng hiển thị
let historyDisplayLimit = 10; // Đổi thành 10 lần gần nhất

function renderPracticeHistory() {
    const container = document.getElementById('practice-history-container');
    const viewAllContainer = document.getElementById('view-all-container');
    if (!container) return;

    const history = JSON.parse(localStorage.getItem('zenPracticeHistory')) || [];
    const reversedHistory = [...history].reverse();

    if (reversedHistory.length === 0) {
        container.innerHTML = '<p style="color: #777; font-size: 14px; text-align: center; padding: 20px;">Bạn chưa có dữ liệu thực tập nào. Hãy bắt đầu bài thiền đầu tiên nhé!</p>';
        if (viewAllContainer) viewAllContainer.innerHTML = '';
        return;
    }

    // Cắt dữ liệu 10 records cho màn hình chính
    const displayHistory = reversedHistory.slice(0, historyDisplayLimit);
    container.innerHTML = generateHistoryHTML(displayHistory); // Dùng chung hàm sinh HTML

    // Xử lý nút Xem tất cả
    if (viewAllContainer) {
        if (reversedHistory.length > historyDisplayLimit) {
            viewAllContainer.innerHTML = `
                <button id="btn-view-all-history" style="background: transparent; border: 1px solid #2c4a3e; color: #2c4a3e; padding: 8px 20px; border-radius: 20px; font-size: 13px; cursor: pointer; transition: 0.2s;">
                    Xem tất cả (${reversedHistory.length})
                </button>
            `;
            
            // MỞ MODAL THAY VÌ XỔ RA GIAO DIỆN CHÍNH
            document.getElementById('btn-view-all-history').addEventListener('click', () => {
                document.getElementById('all-history-list').innerHTML = generateHistoryHTML(reversedHistory);
                document.getElementById('all-history-modal').classList.remove('hidden');
                document.body.classList.add('no-scroll'); document.documentElement.classList.add('no-scroll');
            });
        } else {
            viewAllContainer.innerHTML = ''; 
        }
    }
}

// Hàm phụ trợ sinh ra mã HTML cho thẻ lịch sử (để dùng chung cho cả ngoài web lẫn trong Modal)
// Chữ lấy từ CSV/cloud luôn hiển thị dạng chữ, không chạy như HTML
function escapeHtml(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function generateHistoryHTML(historyArray) {
    let htmlContent = '';
    historyArray.forEach(session => {
        let benefitsHtml = '';
        
        if (session.benefits && session.benefits.length > 0) {
            benefitsHtml = session.benefits.map(b => {
                const groupName = BENEFIT_COLOR_MAP[b] || 'empty';
                return `<span class="history-chip chip-${groupName}" style="padding: 4px 10px; border-radius: 12px; font-size: 12px; display: inline-block;">${escapeHtml(b)}</span>`;
            }).join('');
        } else {
            benefitsHtml = `<span style="color: #999; font-size: 13px; font-style: italic; display: flex; align-items: center; gap: 5px;">
                Chưa ghi nhận tác dụng bài thiền.
            </span>`;
        }

        const rawDate = session.displayDate || session.date || "";
        let timeStr = "";
        let dateStr = rawDate;

        if (rawDate.includes(" - ")) {
            const parts = rawDate.split(" - ");
            timeStr = parts[0].trim(); 
            dateStr = parts[1].trim(); 
        }

        // --- XỬ LÝ HIỂN THỊ TÊN BÀI THIỀN ---
        // Đảm bảo tương thích ngược: Nếu dữ liệu cũ không có trackTitle thì bỏ qua
        let titleHtml = "";
        if (session.trackTitle) {
            titleHtml = `<span style="margin: 0 4px; color: #ddd;">•</span> <span style="color: #5a7365; font-weight: 600;">${escapeHtml(session.trackTitle)}</span>`;
        }

        htmlContent += `
            <div class="history-list-item" style="padding: 16px 0; border-bottom: 1px solid #f0f0f0;">
                
                <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px;">
                    
                    <div style="display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;">
                        <strong style="color: #2c4a3e; font-size: 16px; letter-spacing: 0.3px;">
                            ${escapeHtml(dateStr)}
                        </strong>
                        <span style="color: #888; font-size: 13px;">
                            lúc ${escapeHtml(timeStr)} <span style="margin: 0 4px; color: #ddd;">•</span> ${session.duration} Phút ${titleHtml}
                        </span>
                    </div>

                    <button class="btn-edit-record" data-id="${session.id}" style="background: transparent; border: none; color: #aaa; font-size: 13px; cursor: pointer; white-space: nowrap;">
                        <span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-label="Sửa"><path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3"/></svg></span>
                    </button>
                </div>
                
                <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                    ${benefitsHtml}
                </div>
                
            </div>
        `;
    });
    return htmlContent;
}

// Xử lý đóng Modal Lịch sử
document.getElementById('btn-close-history-modal').addEventListener('click', () => {
    document.getElementById('all-history-modal').classList.add('hidden');
    document.body.classList.remove('no-scroll'); document.documentElement.classList.remove('no-scroll');
});

// ==========================================
// HỆ THỐNG XUẤT / NHẬP DỮ LIỆU BẰNG CSV
// ==========================================

// Bọc ngoặc kép, nhân đôi dấu " bên trong (chuẩn CSV)
function csvText(value) {
    return `"${String(value || '').replace(/"/g, '""')}"`;
}

// Đọc CSV: hiểu ô có ngoặc kép, dấu "" và xuống dòng
function parseCsv(text, delimiter) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c !== '"') cell += c;
            else if (text[i + 1] === '"') { cell += '"'; i++; }
            else quoted = false;
        } else if (c === '"' && cell === '') quoted = true;
        else if (c === delimiter) { row.push(cell); cell = ''; }
        else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
        else if (c !== '\r') cell += c;
    }
    row.push(cell);
    rows.push(row);
    return rows.filter(r => r.some(v => v.trim() !== ''));
}

// Excel có thể lưu bằng dấu ; hoặc gói cả dòng vào 1 cột: xử lý cả hai
function readCsvRows(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const firstLine = clean.split('\n')[0];
    const delimiter = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
    return parseCsv(clean, delimiter).map(r =>
        r[0].includes(',') && r.slice(1).every(v => v === '') ? parseCsv(r[0], ',')[0] : r
    ).map(r => r.map(v => v.trim()));
}

// ID 13 chữ số có thể bị Excel đổi thành 1.75E+12: khôi phục chính xác từ ISO_Date
function recoverId(rawId, isoDate) {
    return /^\d{13}$/.test(rawId) ? Number(rawId) : Date.parse(isoDate);
}

// 1. XUẤT DỮ LIỆU (EXPORT CSV): buổi tập, khảo sát, hoặc cả hai trong một file
const PRACTICE_HEADER = "ID,ISO_Date,Ngày giờ hiển thị,Thời lượng (phút),Bài thiền,Thành quả";
const SURVEY_HEADER = "ID_Khảo_sát,ISO_Date,Ngày giờ,Mã bài,Tên bài,Điểm gốc (10-40),Điểm (/100),Mức";
const readList = key => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; } };
const DATA_NAMES = { practice: "lịch sử thiền tập", survey: "lịch sử khảo sát" };
const DATA_KEYS = { practice: "zenPracticeHistory", survey: "meditation_survey_history" };

function askExport(primary) {
    const other = primary === "practice" ? "survey" : "practice";
    const has = type => readList(DATA_KEYS[type]).length > 0;
    if (!has(primary) && !has(other)) return alert("Chưa có dữ liệu để xuất.");

    const main = has(primary) ? primary : other;
    const message = has(primary)
        ? `File ${DATA_NAMES[main]} sẽ được tải về máy của bạn.`
        : `Chưa có ${DATA_NAMES[primary]}. Bạn có muốn tải ${DATA_NAMES[other]}?`;
    let check = null;
    zenModal("Xuất file CSV?", message, "Xuất file",
        () => exportCSV(check?.checked ? ["practice", "survey"] : [main]), "Hủy");

    if (has(primary) && has(other)) {
        const label = document.createElement("label");
        label.className = "export-option";
        label.innerHTML = `<input type="checkbox" checked> Xuất kèm ${DATA_NAMES[other]}`;
        check = label.firstChild;
        [...document.querySelectorAll(".zen-actions")].pop().before(label);
    }
}

function practiceCsv() {
    return [PRACTICE_HEADER, ...readList(DATA_KEYS.practice).map(row => [
        row.id || "",
        row.isoDate || "",
        csvText(row.displayDate), // Bọc ngoặc kép để Excel không tự sửa format ngày
        row.duration || 0,
        csvText(row.trackTitle),
        csvText((row.benefits || []).join(' | '))
    ].join(','))].join('\n');
}

function surveyCsv() {
    return [SURVEY_HEADER, ...readList(DATA_KEYS.survey).map(r => {
        const view = surveyData ? toView(r) : r; // bản ghi cũ: cột Điểm gốc giữ nguyên để nhập lại đúng
        return [
            r.id || "",
            r.id ? new Date(r.id).toISOString() : "",
            csvText(r.date),
            csvText(r.surveyId),
            csvText(surveyData ? findSurvey(view.surveyId)?.title : ""),
            r.score,
            surveyData ? pct(view.score) : "",
            csvText(surveyData ? surveyData.levels[levelOf(view.score)].name : r.state)
        ].join(',');
    })].join('\n');
}

function exportCSV(types) {
    const blocks = types.map(t => t === "practice" ? practiceCsv() : surveyCsv());
    const name = types.map(t => t === "practice" ? "BuoiThien" : "KhaoSat").join("_");
    // BOM để Excel mở tiếng Việt không lỗi font
    const blob = new Blob(["\uFEFF" + blocks.join('\n\n') + '\n'], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `ThienDinh_${name}_${new Date().toLocaleDateString('en-CA')}.csv`; // ngày theo giờ máy
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

document.getElementById('btn-export-csv').addEventListener('click', () => askExport("practice"));
document.getElementById('btn-export-survey').addEventListener('click', () => askExport("survey"));

// 2. KÍCH HOẠT HỘP THOẠI CHỌN FILE (hai nơi dùng chung)
['btn-import-csv', 'btn-import-survey'].forEach(id => document.getElementById(id).addEventListener('click', () => {
    document.getElementById('file-import-csv').click();
}));

// 3. NHẬP DỮ LIỆU: tự nhận biết từng khối theo dòng tiêu đề
function headerType(row) {
    const text = row.join(',').toLowerCase().normalize('NFC');
    if (text.includes("id") && text.includes("iso_date") && text.includes("thời lượng")) return "practice";
    if (text.includes("mã bài") && text.includes("điểm gốc")) return "survey";
    return null;
}

function parsePracticeRow(cols) {
    const id = recoverId(cols[0], cols[1]);
    const duration = parseInt(cols[3], 10);
    if (isNaN(id) || isNaN(duration)) throw new Error("practice");
    return {
        id,
        isoDate: isNaN(Date.parse(cols[1])) ? new Date(id).toISOString() : cols[1],
        displayDate: cols[2],
        duration,
        trackTitle: cols[4],
        benefits: (cols[5] || "").split('|').map(b => b.trim()).filter(Boolean)
    };
}

function parseSurveyRow(cols) {
    const score = Number(cols[5]);
    if (!Number.isInteger(score) || score < 10 || score > 40) throw new Error("survey");
    const record = { date: cols[2], score, state: cols[7] || "" };
    if (cols[3]) record.surveyId = cols[3];
    const id = cols[0] ? recoverId(cols[0], cols[1]) : NaN;
    if (!isNaN(id)) {
        record.id = id;
        // Lấy lại ngày giờ từ ID, phòng khi Excel đổi định dạng
        record.date = new Date(id).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    return record;
}

// Cùng cách nhận diện và sắp xếp với sync.js
const surveyKeyOf = r => String(r.id || `${r.surveyId}|${r.date}|${r.score}`);
function surveyTimeOf(r) {
    if (r.id) return r.id;
    const m = /(\d+):(\d+)\D+(\d+)\/(\d+)\/(\d+)/.exec(r.date || "");
    return m ? new Date(m[5], m[4] - 1, m[3], m[1], m[2]).getTime() : 0;
}

function mergePractice(imported) {
    const current = readList(DATA_KEYS.practice);
    const ids = new Set(current.map(r => r.id));
    const added = imported.filter(r => !ids.has(r.id) && ids.add(r.id));
    if (!added.length) return 0;
    localStorage.setItem(DATA_KEYS.practice, JSON.stringify([...current, ...added].sort((a, b) => a.id - b.id)));
    window.dispatchEvent(new Event('zen-history-changed'));
    refreshAfterChange();
    renderRecap();
    return added.length;
}

function mergeSurveyResults(imported) {
    const current = readList(DATA_KEYS.survey);
    const keys = new Set(current.map(surveyKeyOf));
    // addedAt: để đồng bộ không loại bản ghi vừa khôi phục sau khi đã "Xóa Lịch Sử"
    const added = imported.filter(r => !keys.has(surveyKeyOf(r)) && keys.add(surveyKeyOf(r)))
        .map(r => ({ ...r, addedAt: Date.now() }));
    const merged = [...current, ...added].sort((a, b) => surveyTimeOf(b) - surveyTimeOf(a)).slice(0, 20);
    const count = merged.filter(r => added.includes(r)).length;
    if (!count) return 0;
    localStorage.setItem(DATA_KEYS.survey, JSON.stringify(merged));
    window.dispatchEvent(new Event('zen-survey-changed'));
    if (surveyData) { renderSurveyList(); renderSurveyHistory(); }
    return count;
}

function importCSV(text) {
    const data = { practice: [], survey: [] };
    let type = null;
    try {
        for (const cols of readCsvRows(text)) {
            if (cols.every(v => !v)) continue;
            const header = headerType(cols);
            if (header) { type = header; continue; }
            if (!type) return alert('Lỗi: File CSV không đúng cấu trúc hoặc sai bảng mã. Trong Excel, hãy lưu dạng "CSV UTF-8".');
            if (type === "practice" && cols.length >= 6) data.practice.push(parsePracticeRow(cols));
            if (type === "survey" && cols.length >= 8) data.survey.push(parseSurveyRow(cols));
        }
    } catch (e) {
        // Có lỗi thì không ghi gì cả
        return alert("Lỗi: Dữ liệu trong file đã bị hỏng hoặc sai định dạng số. Chưa có gì được nhập.");
    }
    if (!data.practice.length && !data.survey.length) return alert("Lỗi: File CSV trống hoặc không có dữ liệu.");

    const sessions = mergePractice(data.practice), surveys = mergeSurveyResults(data.survey);
    const done = [sessions && `${sessions} buổi tập`, surveys && `${surveys} kết quả khảo sát`].filter(Boolean).join(" và ");
    const note = data.survey.length ? " Lịch sử khảo sát giữ tối đa 20 kết quả mới nhất." : "";
    alert((done ? `Khôi phục thành công! Đã bổ sung ${done}.` : "Không có dữ liệu mới nào được thêm.") + note);
}

document.getElementById('file-import-csv').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        importCSV(e.target.result);
        event.target.value = ''; // Reset input để có thể nạp lại file
    };
    reader.readAsText(file);
});

// Bắt sự kiện click vào nút "Chỉnh sửa" (Dùng Event Delegation vì thẻ HTML được sinh ra động)
document.addEventListener('click', (e) => {
    // Dùng closest() để quét tìm element cha có class btn-edit-record
    const editBtn = e.target.closest('.btn-edit-record');
    
    if (editBtn) {
        // Lấy ID từ chính cái nút đó
        const recordId = parseInt(editBtn.getAttribute('data-id'));
        openEditModal(recordId);
    }
});

function openEditModal(recordId) {
    const history = JSON.parse(localStorage.getItem('zenPracticeHistory')) || [];
    const record = history.find(r => r.id === recordId);
    if (!record) return;

    // Gán ID đang edit
    editingRecordId = recordId;

    // --- THÊM DÒNG NÀY ĐỂ FIX BUG: Tự động đóng Modal All History (nếu đang mở) ---
    const historyModal = document.getElementById('all-history-modal');
    if (historyModal && !historyModal.classList.contains('hidden')) {
        historyModal.classList.add('hidden');
    }

    // 1. Mở lại Modal Kết Thúc Thiền (Sử dụng lại UI cũ cho đồng bộ)
    const modal = document.getElementById('completion-modal');
    
    // Đổi tiêu đề để user biết đang ở chế độ Edit
    modal.querySelector('.modal-title').innerText = "Cập nhật ghi nhận";
    modal.querySelector('.modal-desc').innerText = `Lần tập: ${record.displayDate || record.date} (${record.duration} phút)\nBạn muốn bổ sung thêm điều gì?`;

    // 2. Xóa các lựa chọn cũ trên Modal
    document.querySelectorAll('#benefit-chips .chip').forEach(chip => {
        chip.classList.remove('active');
        // 3. Đánh dấu (Active) những lợi ích mà record này đã có
        const chipValue = chip.getAttribute('data-value');
        if (record.benefits && record.benefits.includes(chipValue)) {
            chip.classList.add('active');
            selectedBenefits.push(chipValue); // Push vào mảng tạm để lúc Save sẽ lưu
        }
    });

    selectedBenefits = record.benefits ? [...record.benefits] : []; // Khởi tạo mảng selected

    // 4. Hiển thị Modal
    modal.classList.remove('hidden');
    document.body.classList.add('no-scroll'); document.documentElement.classList.add('no-scroll');
}

// Hàm tự động tạo mã ảnh SVG cho các Huy hiệu theo từng mốc tiến hóa
// ===== Cấp 5 (600h, 800h, 1000h): tím hoàng gia viền vàng =====
function topStops(id, list) {
    return list.map((c, i) => `<stop offset="${i / (list.length - 1)}" stop-color="${c}"/>`).join('');
}

function generateTopHourSVG(hours) {
    const id = 'top' + hours;
    const star = 'M0-8Q1-1 8 0Q1 1 0 8Q-1 1-8 0Q-1-1 0-8Z';
    const text = (y, size) => `<text x="0" y="${y}" font-family="'Plus Jakarta Sans', sans-serif" font-size="${size}" font-weight="800" fill="#ffe9a8" text-anchor="middle">${hours}h</text>`;
    const gold = `<linearGradient id="${id}au" x1="0" y1="0" x2="1" y2="1">${topStops(id, ['#fff6c6', '#d9a328', '#fff0a0', '#c58a14'])}</linearGradient>`;
    const halo = (color) => `<radialGradient id="${id}h"><stop offset=".65" stop-color="${color}" stop-opacity=".7"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;

    if (hours < 1000) {
        // 600h: kim cương; 800h: ngôi sao trên quỹ đạo
        const art = hours < 800
            ? `<path d="M-18-20L-10-30H10L18-20L0 2Z" fill="#dff6ff" stroke="#fff"/>
               <path d="M-18-20H18M-10-30L-6-20L0 2L6-20L10-30M-6-20L0-30L6-20" fill="none" stroke="#5aa9e6" stroke-width="1.2"/>
               <g fill="#fff6c8"><path d="${star}" transform="translate(-30 -8) scale(.6)"/><path d="${star}" transform="translate(30 -12) scale(.5)"/></g>`
            : `<ellipse cx="0" cy="-15" rx="32" ry="10" fill="none" stroke="url(#${id}au)" stroke-width="2" transform="rotate(-18 0 -15)"/>
               <path d="${star}" transform="translate(0 -15) scale(2.2)" fill="#fff"/>
               <g fill="#fff6c8"><circle cx="-26" cy="-20" r="1.8"/><circle cx="22" cy="-33" r="1.5"/><circle cx="30" cy="2" r="1.8"/><circle cx="-30" cy="6" r="1.4"/><circle cx="28" cy="-20" r="2.6"/></g>`;
        return `<svg viewBox="-50 -50 100 100" width="100%" height="100%" overflow="visible" xmlns="http://www.w3.org/2000/svg">
            <defs>${gold}${halo('#9a86ff')}
                <linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1">${topStops(id, ['#b86bf0', '#7a22b8', '#360a5e'])}</linearGradient></defs>
            <circle r="57" fill="url(#${id}h)"/>
            <circle r="46" fill="url(#${id}bg)" stroke="url(#${id}au)" stroke-width="4"/>
            ${art}${text(26, 19)}
        </svg>`;
    }

    // 1000h: thiên hà gồm các hạt sao nhỏ (số ngẫu nhiên cố định, lần nào vẽ cũng giống nhau)
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const colors = ['#ffffff', '#bfe3ff', '#d9c4ff', '#ffd9ee', '#ffe9a8'];
    const n = (v) => v.toFixed(1);
    let stars = '';
    for (let i = 0; i < 420; i++) {
        const t = Math.pow(rnd(), 0.8);
        const radius = 5 + t * 56 + (rnd() - 0.5) * 7;
        const angle = (i % 3) * 2.094 + t * 4.6 + (rnd() - 0.5) * 1.1;
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius * 0.62;
        const cx = x * 0.94 + y * 0.343, cy = -x * 0.343 + y * 0.94 - 8;
        stars += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(0.4 + rnd() * rnd() * 1.5 * (1.1 - t * 0.5))}" fill="${colors[Math.floor(rnd() * 5)]}" opacity="${n(0.6 + rnd() * 0.4)}"/>`;
    }
    let pearls = '';
    for (let i = 0; i < 40; i++) {
        const a = i * Math.PI / 20;
        pearls += `<circle cx="${n(Math.cos(a) * 72)}" cy="${n(Math.sin(a) * 72)}" r="${i % 2 ? 1.2 : 2.2}" fill="#ffe9a0"/>`;
    }
    const gems = [[0, -80], [80, 0], [0, 80], [-80, 0]]
        .map(([x, y]) => `<path d="M${x} ${y - 9}l7 9l-7 9l-7-9z" fill="#e9fbff" stroke="#8a6410"/>`).join('');
    return `<svg viewBox="-78 -78 156 156" width="100%" height="100%" overflow="visible" xmlns="http://www.w3.org/2000/svg">
        <defs>${gold}${halo('#ffd86a')}
            <radialGradient id="${id}sky">${topStops(id, ['#3d2a78', '#1a0f48', '#0a0624'])}</radialGradient>
            <radialGradient id="${id}core"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#ffe6a6" stop-opacity=".85"/><stop offset="1" stop-color="#ffe6a6" stop-opacity="0"/></radialGradient></defs>
        <circle r="100" fill="url(#${id}h)"/>
        <circle r="84" fill="url(#${id}au)"/><circle r="76" fill="#1a0f48"/>${pearls}
        <circle r="68" fill="url(#${id}sky)" stroke="url(#${id}au)" stroke-width="2.5"/>
        ${stars}<circle cy="-8" r="17" fill="url(#${id}core)"/>${gems}${text(52, 30)}
    </svg>`;
}

function generateBadgeSVG(milestone) {
    if (milestone >= 600) return generateTopHourSVG(milestone);
    let colorStart, colorEnd, textSize, textLabel, bgShape, textY;

    // Path chuẩn của 1 ngôi sao 5 cánh (Dùng chung để dễ quản lý)
    const starPath = "M0 -6 L1.5 -1.5 L6 -1.5 L2.5 1 L4 6 L0 3.5 L-4 6 L-2.5 1 L-6 -1.5 L-1.5 -1.5 Z";

    if (milestone === 0) {
        // CẤP 0: HẠT GIỐNG (Giữ nguyên hình hạt mầm mộc mạc)
        colorStart = "#e8b48a"; colorEnd = "#8c5a35";
        textLabel = "SEED"; textSize = "14"; textY = "34.5"; // Chữ nằm chính giữa
        bgShape = `<path d="M32 20 C 40 30 42 42 32 48 C 22 42 24 30 32 20 Z" fill="#ffffff" opacity="0.4"/>`;
        
    } else if (milestone <= 7) {
        // CẤP 1 (1h, 3h, 7h): 1 SAO TO (Nổi bật)
        colorStart = "#ffc93d"; colorEnd = "#e8741f";
        textLabel = milestone + "h"; textSize = "18"; textY = "38"; // Chữ hạ thấp xuống để nhường chỗ cho sao
        bgShape = `<g transform="translate(32, 16) scale(1.3)"><path d="${starPath}" fill="#ffffff" opacity="0.8"/></g>`;
        
    } else if (milestone <= 70) {
        // CẤP 2 (10h, 30h, 70h): 2 SAO CÂN XỨNG
        colorStart = "#79c8ae"; colorEnd = "#297957";
        textLabel = milestone + "h"; textSize = "18"; textY = "38";
        bgShape = `
            <g fill="#ffffff" opacity="0.8">
                <g transform="translate(22, 16) scale(1.1)"><path d="${starPath}"/></g>
                <g transform="translate(42, 16) scale(1.1)"><path d="${starPath}"/></g>
            </g>`;
            
    } else if (milestone <= 400) {
        // CẤP 3 (100h, 200h, 400h): 3 SAO (Đội hình vương miện)
        colorStart = "#5468ee"; colorEnd = "#1c2aa8";
        textLabel = milestone + "h"; textSize = "18"; textY = "38";
        bgShape = `
            <g fill="#ffffff" opacity="0.8">
                <g transform="translate(32, 11) scale(1.1)"><path d="${starPath}"/></g>
                <g transform="translate(18, 17) scale(0.9)"><path d="${starPath}"/></g>
                <g transform="translate(46, 17) scale(0.9)"><path d="${starPath}"/></g>
            </g>`;
            
    } else {
        // CẤP 4 (600h+): KHAI SÁNG TÂM TRÍ (Họa tiết Vũ trụ siêu cấp)
        colorStart = "#8041e6"; colorEnd = "#379eb2";
        textLabel = milestone + "h"; textSize = "14"; textY = "34.5"; // Chữ về lại chính giữa
        bgShape = `
            <g opacity="0.8">
                <path d="M32 4 L36 24 L56 28 L38 36 L44 56 L32 42 L20 56 L26 36 L8 28 L28 24 Z" fill="#ffffff"/>
                <circle cx="32" cy="32" r="16" fill="none" stroke="#ffffff" stroke-width="1.5"/>
                <circle cx="32" cy="32" r="22" fill="none" stroke="#ffffff" stroke-width="1" stroke-dasharray="2 3"/>
            </g>`;
    }

    return `
    <svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="grad${milestone}" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="${colorStart}" />
                <stop offset="100%" stop-color="${colorEnd}" />
            </linearGradient>
            <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
                <feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.15"/>
            </filter>
        </defs>
        
        <circle cx="32" cy="32" r="30" fill="url(#grad${milestone})" filter="url(#shadow)"/>
        
        <!-- Họa tiết (thay đổi theo cấp độ) -->
        ${bgShape}
        
        <text x="32" y="${textY}" font-family="system-ui, sans-serif" font-size="${textSize}" font-weight="800" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${textLabel}</text>
    </svg>`;
}

// Đủ 100 lần thì thay số bằng "Viên mãn"
function benefitTag(count) {
    return count >= 100 ? 'Viên mãn' : `${count}/100`;
}

function renderDashboard() {
    const history = JSON.parse(localStorage.getItem('zenPracticeHistory')) || [];

    let totalMinutes = 0;
    let currentMonthDays = new Set();
    let weekStarts = new Set(); 
    
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    // 1. Lọc data cơ bản
    function getMonday(d) {
        let date = new Date(d);
        let day = date.getDay();
        let diff = date.getDate() - day + (day === 0 ? -6 : 1);
        return new Date(date.setDate(diff)).setHours(0,0,0,0);
    }

    history.forEach(record => {
        totalMinutes += parseInt(record.duration) || 0;
        const dateObj = new Date(record.isoDate || record.timestamp);

        if (dateObj.getMonth() === currentMonth && dateObj.getFullYear() === currentYear) {
            currentMonthDays.add(dateObj.getDate());
        }
        weekStarts.add(getMonday(dateObj));
    });

    // =====================================
    // BOX 1: TỔNG GIỜ & HUY HIỆU (ENGLISH SVG)
    // =====================================
    const totalHours = totalMinutes / 60;
    const MILESTONES = [0, 1, 3, 7, 10, 30, 70, 100, 200, 400, 600, 800, 1000];
    
    let currentMilestone = 0;
    let nextMilestone = 1;
    
    for (let i = 0; i < MILESTONES.length; i++) {
        if (totalHours >= MILESTONES[i]) {
            currentMilestone = MILESTONES[i];
            nextMilestone = MILESTONES[i+1] || MILESTONES[i]; 
        } else {
            break;
        }
    }
    // === CHÈN TẠM DÒNG NÀY ĐỂ TEST UI (Xóa đi khi test xong) ===
    //currentMilestone = 5000; // Thử đổi số này thành 1, 5, 20, 100 để xem các màu
    // ============================================================
    let progressPercent = (totalHours / nextMilestone) * 100;
    if (progressPercent > 100) progressPercent = 100;

    // Render Box 1 (Đổ mã SVG vào thẻ thay vì ghi Text)
    document.getElementById('dash-total-val').innerText = totalMinutes; 
    document.getElementById('dash-current-badge').innerHTML = generateBadgeSVG(currentMilestone);
    
    document.getElementById('dash-progress-fill').style.width = progressPercent + "%";
    document.getElementById('dash-prog-start').innerText = (totalHours).toFixed(1) + "h";
    document.getElementById('dash-prog-end').innerText = nextMilestone + "h";
    // Cập nhật sự kiện click để truyền đúng tên Huy hiệu Thời gian hiện tại
    const currentBadgeObj = BADGE_CATALOG.find(b => b.id === currentMilestone) || BADGE_CATALOG[0];
    document.getElementById('dash-current-badge').setAttribute('onclick', `openCategoryModal('time', '${currentBadgeObj.name}')`);
    // =====================================
    // BOX 2: MẠCH DUY TRÌ (WEEKLY STREAKS)
    // =====================================
    let sortedWeeks = Array.from(weekStarts).sort((a, b) => b - a); // Từ mới -> cũ
    
    let currentStreak = 0;
    let longestStreak = 0;
    let tempLongest = 0;

    const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;
    const thisMonday = getMonday(new Date());
    const lastMonday = thisMonday - ONE_WEEK;

    if (sortedWeeks.length > 0) {
        // --- Tính Current Streak ---
        if (sortedWeeks[0] === thisMonday || sortedWeeks[0] === lastMonday) {
            currentStreak = 1;
            let checkMonday = sortedWeeks[0];
            for (let i = 1; i < sortedWeeks.length; i++) {
                if (checkMonday - sortedWeeks[i] === ONE_WEEK) {
                    currentStreak++;
                    checkMonday = sortedWeeks[i];
                } else {
                    break;
                }
            }
        }

        // --- Tính Longest Streak ---
        tempLongest = 1;
        longestStreak = 1;
        for (let i = 0; i < sortedWeeks.length - 1; i++) {
            if (sortedWeeks[i] - sortedWeeks[i+1] === ONE_WEEK) {
                tempLongest++;
                if (tempLongest > longestStreak) longestStreak = tempLongest;
            } else {
                tempLongest = 1; // Reset nếu đứt mạch
            }
        }
    }

    // Render BOX 2
    document.getElementById('dash-current-streak').innerText = currentStreak;
    document.getElementById('dash-longest-streak').innerText = longestStreak;
    
    // --- THUẬT TOÁN LOGIC TÌM BADGE CHUẨN ---
    let targetStreakBadge = STREAK_CATALOG[0]; // Mặc định hiển thị mốc thấp nhất (10w)
    let isStreakUnlocked = false;

    // Tìm huy hiệu cao nhất MÀ NGƯỜI DÙNG ĐÃ ĐẠT ĐƯỢC
    let achievedStreakBadge = null;
    for (let i = 0; i < STREAK_CATALOG.length; i++) {
        if (longestStreak >= STREAK_CATALOG[i].id) {
            achievedStreakBadge = STREAK_CATALOG[i];
        }
    }

    if (achievedStreakBadge) {
        // Đã đạt được ít nhất 1 mốc -> Show mốc cao nhất đã đạt
        targetStreakBadge = achievedStreakBadge;
        isStreakUnlocked = true;
    } else {
        // Chưa đạt mốc nào (VD: 2w) -> Show mốc 10w nhưng ở trạng thái KHÓA XÁM
        targetStreakBadge = STREAK_CATALOG[0];
        isStreakUnlocked = false;
    }

    // Đổ SVG vào HTML
    const streakBadgeContainer = document.getElementById('dash-streak-badge');
    streakBadgeContainer.innerHTML = generateStreakSVG(targetStreakBadge.id);
    
    // Áp dụng bộ lọc xám nếu chưa mở khóa
    if (!isStreakUnlocked) {
        streakBadgeContainer.classList.add('trophy-locked');
    } else {
        streakBadgeContainer.classList.remove('trophy-locked');
    }
    
    // Gán sự kiện click để focus đúng vào badge đang hiển thị
    streakBadgeContainer.setAttribute('onclick', `openCategoryModal('streak', '${targetStreakBadge.name}')`);

    // Khởi tạo Lưới Lịch Tích Lũy
    initMonthlyCalendar(history);

    // =====================================
    // BOX 4: KHUNG GIỜ QUEN THUỘC (TIME DISTRIBUTION)
    // =====================================
    let hourlyCounts = new Array(24).fill(0);
    
    history.forEach(record => {
        const dateObj = new Date(record.isoDate || record.timestamp);
        const hour = dateObj.getHours(); 
        hourlyCounts[hour]++;
    });

    // 1. Tìm Max để tính chiều cao tỷ lệ % cho cột biểu đồ
    const maxCount = Math.max(...hourlyCounts, 1); 

    // 2. Tìm Top 3 khung giờ có số lần tập cao nhất
    let topHoursList = [];
    for (let i = 0; i < 24; i++) {
        if (hourlyCounts[i] > 0) {
            topHoursList.push({ hour: i, count: hourlyCounts[i] });
        }
    }
    topHoursList.sort((a, b) => b.count - a.count);
    
    // Lấy mảng giờ (để check tô màu) và mảng Object (để in text)
    let top3Hours = topHoursList.slice(0, 3).map(item => item.hour);
    let top3Data = topHoursList.slice(0, 3);

    // 3. Hiển thị text Top 3 kèm theo số lần (metric rõ ràng)
    const topHoursText = top3Data.length > 0 
        ? top3Data.map(item => 
            // white-space: nowrap giúp giữ thời gian và số lần không bao giờ bị rớt dòng tách rời nhau
            `<span style="white-space: nowrap; color:#e67e22;">${String(item.hour).padStart(2, '0')}:00 <span style="color:#48725e; font-size: 0.9em;">(${item.count} lần)</span></span>`
          ).join(' <span style="color:#ddd; margin: 0 6px;">•</span> ')
        : "--:--";
    document.getElementById('dash-top-hours').innerHTML = topHoursText;

    // 4. Vẽ 24 cột biểu đồ
    let chartHtml = '';
    for (let i = 0; i < 24; i++) {
        const count = hourlyCounts[i];
        const heightPercent = (count / maxCount) * 100;
        const isTopHour = top3Hours.includes(i) ? 'top-hour' : '';
        const timeLabel = `${String(i).padStart(2, '0')}:00`;
        
        // Nếu số lần = 0: Ẩn hoàn toàn cột (chiều cao = 0, background trong suốt)
        // Nếu số lần > 0: Hiện con số nhỏ ở trên đỉnh và tính chiều cao tối thiểu để dễ bấm
        const countDisplay = count > 0 ? `<div style="font-size: 9px; color: #888; font-weight: 700; margin-bottom: 2px;">${count}</div>` : '';
        const barStyle = count > 0 ? `height: ${Math.max(heightPercent, 5)}%; min-height: 4px;` : `height: 0px; min-height: 0px; background: transparent;`;
        
        chartHtml += `
            <div class="chart-bar-wrapper" style="align-items: center;">
                <div class="chart-tooltip">${timeLabel} - ${count} lần</div>
                ${countDisplay}
                <div class="chart-bar ${isTopHour}" style="${barStyle}"></div>
            </div>
        `;
    }
    document.getElementById('hourly-chart-container').innerHTML = chartHtml;
    // =====================================
    // BOX 5: THÀNH QUẢ THIỀN TẬP (BENEFITS PEBBLES)
    // =====================================
    // 1. Thống kê số lần đạt được từng Benefit
    let benefitCounts = {};
    history.forEach(record => {
        if (record.benefits && Array.isArray(record.benefits)) {
            record.benefits.forEach(b => {
                benefitCounts[b] = (benefitCounts[b] || 0) + 1;
            });
        }
    });

    // 2. Lọc ra danh sách các Thành quả ĐÃ ĐẠT ĐƯỢC (count > 0) để show lên Dashboard
    let achievedBenefitsHtml = '';
    let achievedCount = 0;

    // Nhiều lần nhất lên đầu
    const ranked = BENEFITS_CONFIG.flatMap(category => category.items)
        .sort((a, b) => (benefitCounts[b.value] || 0) - (benefitCounts[a.value] || 0));
    ranked.forEach(item => {
            const count = benefitCounts[item.value] || 0;
            if (count > 0) { // Chỉ show những cái đã từng đạt ít nhất 1 lần
                achievedCount++;
                
                // Đậm dần theo số lần, đủ 100 lần thì sáng viền
                const look = benefitLook(count);
                const svgPebble = generateBenefitSVG(item.groupClass, item.value);
                
                achievedBenefitsHtml += `
                    <div style="display: flex; flex-direction: column; align-items: center; width: 64px; flex-shrink: 0; cursor: pointer;" 
                    onclick="openCategoryModal('benefit', '${item.value}')" 
                    title="${item.value}">
                        <div class="${look.cls}" style="width: 56px; height: 56px; opacity: ${look.opacity}; transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='none'">
                            ${svgPebble}
                        </div>
                        <span class="recap-pebble-count ${count >= 100 ? 'is-full' : ''}" style="margin-top: 4px; white-space: nowrap;">${benefitTag(count)}</span>
                    </div>
                `;
            }
    });

    // 3. Render ra UI
    const benefitRow = document.getElementById('benefit-badges-row');
    benefitRow.style.padding = '12px 12px 10px'; // Chừa chỗ cho viền sáng
    if (achievedCount > 0) {
        benefitRow.innerHTML = achievedBenefitsHtml;
    } else {
        benefitRow.innerHTML = `<div style="font-size: 13px; color: #888; font-style: italic; width: 100%; text-align: center; padding: 10px 0;">Hành trình bắt đầu từ những tĩnh lặng đầu tiên. Hãy thực hành thiền để gieo hạt giống.</div>`;
    }
}

// ==========================================
// TÍNH NĂNG VẼ LỊCH TÍCH LŨY (MINI CALENDAR)
// ==========================================
function initMonthlyCalendar(history) {
    const filter = document.getElementById('dash-month-filter');
    
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    // Gán giá trị mặc định là tháng hiện tại (Format bắt buộc của thẻ là YYYY-MM)
    const formattedMonth = String(currentMonth + 1).padStart(2, '0');
    filter.value = `${currentYear}-${formattedMonth}`;
    
    // Vẽ lịch tháng hiện tại ở lần tải đầu tiên
    renderMiniCalendar(currentMonth, currentYear, history);

    // Nút < > : lùi hoặc tiến một tháng
    const shiftMonth = (step) => {
        const [y, m] = filter.value.split('-').map(Number);
        const d = new Date(y, m - 1 + step, 1);
        filter.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        renderMiniCalendar(d.getMonth(), d.getFullYear(), history);
    };
    document.getElementById('cal-prev').onclick = () => shiftMonth(-1);
    document.getElementById('cal-next').onclick = () => shiftMonth(1);

    // Quẹt ngang trên lịch: trái = tháng sau, phải = tháng trước
    // (bấm hộ nút ‹ › nên tự động không vượt quá tháng hiện tại)
    const swipeArea = document.getElementById('calendar-wrapper');
    let startX = null, startY = null;
    swipeArea.ontouchstart = (e) => {
        const single = e.touches.length === 1;
        startX = single ? e.touches[0].clientX : null;
        startY = single ? e.touches[0].clientY : null;
    };
    swipeArea.ontouchend = (e) => {
        if (startX === null) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        startX = null;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        document.getElementById(dx < 0 ? 'cal-next' : 'cal-prev').click();
    };

    // Lắng nghe sự kiện khi người dùng tự do chọn tháng/năm bất kỳ
    filter.onchange = (e) => {
        if (!e.target.value) return; // Đề phòng user nhấn nút Clear xóa trắng dữ liệu
        
        // Dữ liệu trả về luôn có dạng "YYYY-MM" (VD: "2026-07")
        const [y, m] = e.target.value.split('-').map(Number);
        
        // Truyền vào hàm render (trừ m đi 1 vì Date Object đếm tháng từ 0 - 11)
        renderMiniCalendar(m - 1, y, history);
    };
}

function renderMiniCalendar(month, year, history) {
    const wrapper = document.getElementById('calendar-wrapper');
    const activeDays = new Set();
    
    let monthMins = 0;
    let monthSessions = 0;
    
    // Đếm số ngày có tập và tính tổng thời gian trong tháng được chọn
    history.forEach(record => {
        const d = new Date(record.isoDate || record.timestamp);
        if (d.getMonth() === month && d.getFullYear() === year) {
            activeDays.add(d.getDate());
            monthMins += parseInt(record.duration) || 0;
            monthSessions++;
        }
    });

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const displayMonth = String(month + 1).padStart(2, '0');
    let label = (month === currentMonth && year === currentYear) ? "THÁNG NÀY" : `THÁNG ${displayMonth}/${year}`;
    
    // Cập nhật các con số lên màn hình
    document.getElementById('dash-month-label').innerText = label;
    document.getElementById('dash-month-days').innerText = activeDays.size;
    
    // Cập nhật Thanh Tóm Tắt Tháng
    document.getElementById('summary-month-mins').innerText = monthMins;
    document.getElementById('summary-month-sessions').innerText = monthSessions;
    let avg = monthSessions > 0 ? Math.round(monthMins / monthSessions) : 0;
    document.getElementById('summary-month-avg').innerText = avg;

    // Tính toán mốc ngày để vẽ khung lịch
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay(); 
    const startOffset = firstDay === 0 ? 6 : firstDay - 1; 
    // Khởi tạo các biến để kiểm tra ngày hôm nay
    const todayObj = new Date();
    const isCurrentMonthView = (month === todayObj.getMonth() && year === todayObj.getFullYear());
    const todayDate = todayObj.getDate();

    let html = `<div class="calendar-container">
        <div class="calendar-header">
            <div class="cal-day-name">Mon</div>
            <div class="cal-day-name">Tue</div>
            <div class="cal-day-name">Wed</div>
            <div class="cal-day-name">Thu</div>
            <div class="cal-day-name">Fri</div>
            <div class="cal-day-name">Sat</div>
            <div class="cal-day-name">Sun</div>
        </div>
        <div class="calendar-grid">`;
        
    for (let i = 0; i < startOffset; i++) {
        html += `<div class="cal-slot empty-slot"></div>`;
    }

    // LOGIC MỚI: Kiểm tra và gán class 'today'
    for (let day = 1; day <= daysInMonth; day++) {
        let classNames = "cal-slot";
        
        if (activeDays.has(day)) {
            classNames += " active-day";
        }
        
        if (isCurrentMonthView && day === todayDate) {
            classNames += " today";
        }

        html += `<div class="${classNames}">${day}</div>`;
    }

    html += `</div></div>`;
    wrapper.innerHTML = html;

    // Không cho sang tháng tương lai
    document.getElementById('cal-next').disabled = year * 12 + month >= currentYear * 12 + currentMonth;
}

// === LOGIC CHUYỂN TAB (THỐNG KÊ <-> LỊCH SỬ) ===
const tabStats = document.getElementById('tab-stats');
const tabHistory = document.getElementById('tab-history');
const contentStats = document.getElementById('content-stats');
const contentHistory = document.getElementById('content-history');

if (tabStats && tabHistory) {
    tabStats.addEventListener('click', () => {
        // Đổi màu nút
        tabStats.style.background = '#fff';
        tabStats.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
        tabStats.style.color = '#2c4a3e';
        
        tabHistory.style.background = 'transparent';
        tabHistory.style.boxShadow = 'none';
        tabHistory.style.color = '#888';

        // Hiển thị nội dung
        contentStats.style.display = 'block';
        contentHistory.style.display = 'none';
    });

    tabHistory.addEventListener('click', () => {
        // Đổi màu nút
        tabHistory.style.background = '#fff';
        tabHistory.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
        tabHistory.style.color = '#2c4a3e';
        
        tabStats.style.background = 'transparent';
        tabStats.style.boxShadow = 'none';
        tabStats.style.color = '#888';

        // Hiển thị nội dung
        contentHistory.style.display = 'block';
        contentStats.style.display = 'none';
    });
}

// ==========================================
// HỆ THỐNG TỦ CÚP (TROPHY ROOM)
// ==========================================

// Danh mục toàn bộ Huy hiệu trong Game
const BADGE_CATALOG = [
    { id: 0, group: "1. Giai đoạn Khởi Nguyên", name: "Hạt Giống Tỉnh Thức", desc: "Đã gieo cho mình hạt giống Thiền Định." },
    { id: 1, group: "2. Giai đoạn Tăng Trưởng (1 sao)", name: "1 giờ", desc: "Hoàn thành 1 giờ thiền định đầu tiên." },
    { id: 3, group: "2. Giai đoạn Tăng Trưởng (1 sao)", name: "3 giờ", desc: "Tích lũy đủ 3 giờ thiền định." },
    { id: 7, group: "2. Giai đoạn Tăng Trưởng (1 sao)", name: "7 giờ", desc: "Tích lũy đủ 7 giờ thiền định." },
    { id: 10, group: "3. Giai đoạn Tĩnh Tại (2 sao)", name: "10 giờ", desc: "Tích lũy đủ 10 giờ thiền định." },
    { id: 30, group: "3. Giai đoạn Tĩnh Tại (2 sao)", name: "30 giờ", desc: "Tích lũy đủ 30 giờ thiền định." },
    { id: 70, group: "3. Giai đoạn Tĩnh Tại (2 sao)", name: "70 giờ", desc: "Tích lũy đủ 70 giờ thiền định." },
    { id: 100, group: "4. Giai đoạn Khai Sáng (3 sao)", name: "100 giờ", desc: "Tích lũy đủ 100 giờ thiền định." },
    { id: 200, group: "4. Giai đoạn Khai Sáng (3 sao)", name: "200 giờ", desc: "Tích lũy đủ 200 giờ thiền định." },
    { id: 400, group: "4. Giai đoạn Khai Sáng (3 sao)", name: "400 giờ", desc: "Tích lũy đủ 400 giờ thiền định." },
    { id: 600, group: "5. Giai đoạn Đại Tỉnh Thức", name: "Tuệ Giác", desc: "Tích lũy đủ 600 giờ thiền định. Trí tuệ bắt đầu bừng sáng, thấu suốt thực tại." },
    { id: 800, group: "5. Giai đoạn Đại Tỉnh Thức", name: "Nhất Thể", desc: "Tích lũy đủ 800 giờ thiền định. Kết nối sâu sắc, hòa điệu với vạn vật." },
    { id: 1000, group: "5. Giai đoạn Đại Tỉnh Thức", name: "Đại Viên Mãn", desc: "Tích lũy đủ 1000 giờ thiền định. Chạm đến trạng thái Thiền Định tuyệt đối, nhận thức sâu sắc thế giới quan." }
];
// ==========================================
// HỆ THỐNG DẤU ẤN KIÊN ĐỊNH (WEEK STREAK)
// ==========================================

const STREAK_CATALOG = [
    { id: 2, group: "1. Nền Tảng Kiên Định", name: "Bước Đầu Tiên", desc: "Duy trì thực hành 2 tuần liên tiếp." },
    { id: 5, group: "1. Nền Tảng Kiên Định", name: "Giữ Nhịp An Yên", desc: "Duy trì thực hành 5 tuần liên tiếp." },
    { id: 10, group: "1. Nền Tảng Kiên Định", name: "Dòng Chảy Tĩnh Lặng", desc: "Duy trì thực hành 10 tuần liên tiếp." },
    { id: 20, group: "1. Nền Tảng Kiên Định", name: "Suối Nguồn An Vui", desc: "Duy trì thực hành 20 tuần liên tiếp." },
    { id: 30, group: "2. Nếp Sống Chánh Niệm", name: "Gốc Rễ Vững Bền", desc: "Duy trì thực hành 30 tuần liên tiếp." },
    { id: 40, group: "2. Nếp Sống Chánh Niệm", name: "Hơi Thở Thành Nếp", desc: "Duy trì thực hành 40 tuần liên tiếp." },
    { id: 50, group: "2. Nếp Sống Chánh Niệm", name: "Tâm Kiên Định", desc: "Duy trì thực hành 50 tuần liên tiếp." },
    { id: 60, group: "2. Nếp Sống Chánh Niệm", name: "Bền Bỉ An Nhiên", desc: "Duy trì thực hành 60 tuần liên tiếp." },
    { id: 70, group: "3. Chặng Đường Tỉnh Thức", name: "Lắng Sâu", desc: "Duy trì thực hành 70 tuần liên tiếp." },
    { id: 80, group: "3. Chặng Đường Tỉnh Thức", name: "Tự Tại Giữa Đời", desc: "Duy trì thực hành 80 tuần liên tiếp." },
    { id: 90, group: "3. Chặng Đường Tỉnh Thức", name: "Trí Tuệ Nảy Mầm", desc: "Duy trì thực hành 90 tuần liên tiếp." },
    { id: 100, group: "3. Chặng Đường Tỉnh Thức", name: "Bước Chân Tỉnh Thức", desc: "Duy trì thực hành 100 tuần liên tiếp." },
    { id: 150, group: "4. Nhất Tâm Bất Loạn", name: "Định Lực Vững Vàng", desc: "Duy trì thực hành 150 tuần liên tiếp." },
    { id: 200, group: "4. Nhất Tâm Bất Loạn", name: "Tâm Tĩnh Trí Sáng", desc: "Duy trì thực hành 200 tuần liên tiếp." },
    { id: 250, group: "4. Nhất Tâm Bất Loạn", name: "Đạo Tâm Bất Thoái", desc: "Duy trì thực hành 250 tuần liên tiếp." },
    { id: 300, group: "4. Nhất Tâm Bất Loạn", name: "Kim Cương Tâm", desc: "Duy trì thực hành 300 tuần liên tiếp." }
];

function generateStreakSVG(weeks) {
    let gradientId, fillConfig, dropShadow;
    let textColor = "#ffffff"; // Mặc định chữ màu trắng

    // Thang màu chung với huy hiệu giờ
    const colors = weeks <= 20 ? ['#e8b48a', '#8c5a35']
        : weeks <= 60 ? ['#ffc93d', '#e8741f']
        : weeks <= 100 ? ['#79c8ae', '#297957']
        : weeks <= 200 ? ['#5468ee', '#1c2aa8']
        : ['#b86bf0', '#360a5e'];
    gradientId = `streak-grad-${weeks}`;
    fillConfig = `<linearGradient id="${gradientId}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${colors[0]}" />
                    <stop offset="100%" stop-color="${colors[1]}" />
                  </linearGradient>`;
    // Cấp cao nhất: viền vàng và quầng sáng tím
    const isTop = weeks > 200;
    dropShadow = isTop ? 'style="filter: drop-shadow(0 0 5px #9a86ff)"' : '';

    // Tọa độ vẽ Lục giác bo tròn góc (Rounded Hexagon)
    const hexPath = "M50 4 C53 4 56 6 58 7.5 L88 25 C92 27 94 30 94 34 L94 66 C94 70 92 73 88 75 L58 92.5 C56 94 53 96 50 96 C47 96 44 94 42 92.5 L12 75 C8 73 6 70 6 66 L6 34 C6 30 8 27 12 25 L42 7.5 C44 6 47 4 50 4 Z";
    
    return `
    <svg viewBox="0 0 100 100" width="100%" height="100%">
        <defs>
            ${fillConfig}
        </defs>
        <path d="${hexPath}" fill="url(#${gradientId})" stroke="${isTop ? '#e8b83e' : 'rgba(255,255,255,0.25)'}" stroke-width="${isTop ? 4 : 1.5}" ${dropShadow}></path>
        
        <!-- Căn chỉnh con số và chữ 'w' -->
        <text x="50" y="58" font-family="'Plus Jakarta Sans', sans-serif" font-weight="800" font-size="28" fill="${textColor}" text-anchor="middle" letter-spacing="0.5">
            ${weeks}<tspan font-size="18" font-weight="600" dy="-1">w</tspan>
        </text>
    </svg>`;
}

// ==========================================
// HÀM VẼ SVG: VIÊN ĐÁ CUỘI (BENEFIT PEBBLE)
// ==========================================
// Độ đậm của badge thành quả: 20% (mới đạt) tăng đều đến 100% (đủ 100 lần)
function benefitLook(count) {
    return {
        opacity: 0.2 + 0.8 * Math.min(count, 100) / 100,
        cls: count >= 100 ? 'benefit-full' : ''
    };
}

// Hình vẽ 12 badge thành quả (khung 100x100). scale: độ thu vào trong viền mảnh
const BENEFIT_ART = {
    'Nhẹ nhõm & Buông xả': { scale: 0.82, svg: '<path d="M42 46C38 30 50 20 70 18C72 36 62 50 42 46Z" fill="#fffdf4" /><path d="M36 52L66 22" fill="none" stroke="#f0b25a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 30q6 8 2 16M42 46l-6 6M15 64q12-5 24 0t24 0t23 0M22 75q11-4 22 0t22 0t12 0" fill="none" stroke="#fffdf4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' },
    'Tâm trí sáng tỏ': { scale: 0.82, svg: '<circle cx="50" cy="47" r="28" fill="#fffdf4" opacity=".3"/><path d="M56 22A26 26 0 1 0 74 60A21 21 0 0 1 56 22ZM70 28q1 6 7 7q-6 1-7 7q-1-6-7-7q6-1 7-7Z" fill="#fffdf4" />' },
    'Tươi mới & Tỉnh thức': { scale: 0.82, svg: '<path d="M50 18C58 34 67 42 67 54A17 17 0 0 1 33 54C33 42 42 34 50 18ZM20 70Q48 94 82 66Q52 72 20 70ZM74 26q1 6 7 7q-6 1-7 7q-1-6-7-7q6-1 7-7Z" fill="#fffdf4" /><path d="M40 52q0 10 9 13" fill="none" stroke="#f0ad5c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' },
    'Tái tạo năng lượng': { scale: 0.82, svg: '<path d="M50 16C54 32 74 40 70 60C68 72 60 78 50 78C36 78 28 66 32 52C34 46 38 44 39 38C45 44 45 48 45 52C54 42 46 30 50 16Z" fill="#fffdf4" /><path d="M50 74C42 72 41 62 50 50C54 60 62 68 50 74Z" fill="#f0ad5c"/>' },
    'Nhịp tim hơi thở bình ổn': { scale: 0.82, svg: '<circle cx="37" cy="29" r="12" fill="#fffdf4"/><path d="M18 82Q20 46 38 45Q56 46 59 63L68 76Q71 82 65 82Q60 82 55 74L52 68L54 82Z" fill="#fffdf4" /><path d="M27 66q14-6 18-14q6-3 5 4q-6 9-19 15" fill="none" stroke="#5cbca8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M55 34h11q6 0 5-6t-8-3M55 42h23q7-1 6-7t-9-4M59 50h13q7 1 5 7t-8 3" fill="none" stroke="#fffdf4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' },
    'Cơ thể thư thái': { scale: 0.82, svg: '<circle cx="50" cy="36" r="8.5" fill="#fffdf4"/><path d="M40 84Q45 66 41 52Q27 40 30 24Q34 18 36 25Q36 39 46 46Q50 48 54 46Q64 39 64 25Q66 18 70 24Q73 40 59 52Q55 66 60 84ZM22 66Q12 56 17 46Q28 52 22 66ZM78 66Q88 56 83 46Q72 52 78 66ZM24 76Q28 66 38 68Q34 78 24 76ZM76 76Q72 66 62 68Q66 78 76 76Z" fill="#fffdf4" /><circle cx="22" cy="34" r="3" fill="#ffe9a0"/><circle cx="78" cy="34" r="3" fill="#ffe9a0"/><circle cx="50" cy="19" r="2.6" fill="#ffe9a0"/>' },
    'Giảm cơn đau mỏi': { scale: 0.82, svg: '<g transform="translate(31 49) rotate(-32) scale(.66) translate(-50 -50)"><path d="M50 14C57 22 55 29 54 34C61 28 70 26 76 28C73 37 66 42 57 45C66 46 76 50 80 59C69 62 60 59 53 53L50 84L47 53C40 59 31 62 20 59C24 50 34 46 43 45C34 42 27 37 24 28C30 26 39 28 46 34C45 29 43 22 50 14Z" fill="#fffdf4" /><path d="M50 22V78M50 45L68 33M50 45L32 33M50 52L70 57M50 52L30 57" fill="none" stroke="#3f9a78" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(69 49) rotate(32) scale(.66) translate(-50 -50)"><path d="M50 14C57 22 55 29 54 34C61 28 70 26 76 28C73 37 66 42 57 45C66 46 76 50 80 59C69 62 60 59 53 53L50 84L47 53C40 59 31 62 20 59C24 50 34 46 43 45C34 42 27 37 24 28C30 26 39 28 46 34C45 29 43 22 50 14Z" fill="#fffdf4" /><path d="M50 22V78M50 45L68 33M50 45L32 33M50 52L70 57M50 52L30 57" fill="none" stroke="#3f9a78" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><circle cx="50" cy="48" r="5.5" fill="#fffdf4"/><path d="M44 80L45 62L35 51Q34 46 39 47L47 55Q50 56 53 55L61 47Q66 46 65 51L55 62L56 80L52 80L50 68L48 80Z" fill="#fffdf4" stroke="#3f9a78" stroke-width="1.4"/>' },
    'Phục hồi thể lực': { scale: 0.86, svg: '<circle cx="50" cy="39" r="6.5" fill="#fffdf4"/><path d="M30 86Q42 82 43 72Q46 62 43 54Q40 48 30 45Q22 43 18 37Q26 41 34 40Q29 34 28 26Q34 36 42 40Q37 30 39 20Q42 32 46 45Q50 49 54 45Q58 32 61 20Q63 30 58 40Q66 36 72 26Q71 34 66 40Q74 41 82 37Q78 43 70 45Q60 48 57 54Q54 62 57 72Q58 82 70 86Q60 85 54 88L50 72L46 88Q40 85 30 86Z" fill="#fffdf4" /><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(39 19) rotate(-95)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(28 25) rotate(-125)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(19 37) rotate(-150)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(50 26) rotate(-90)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(61 19) rotate(-85)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(72 25) rotate(-55)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(81 37) rotate(-30)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(20 50) rotate(170)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(79 50) rotate(10)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(29 58) rotate(150)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(70 58) rotate(30)"/><path d="M0 0Q4-6 9 0Q4 6 0 0Z" fill="#fffdf4" transform="translate(48 17) rotate(-100)"/><path d="M45 82Q55 68 48 58Q45 52 50 48" fill="none" stroke="#52b69c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' },
    'Tập trung tư duy sâu': { scale: 0.82, svg: '<circle cx="50" cy="45" r="30" fill="none" stroke="#fffdf4" stroke-width="3"/><circle cx="50" cy="45" r="23" fill="none" stroke="#fffdf4" stroke-width="3"/><circle cx="50" cy="45" r="16" fill="none" stroke="#fffdf4" stroke-width="3"/><path d="M50 32C57 32 60 37 59 44Q58 52 54 55L55 60Q72 62 74 72L76 82Q50 89 24 80L26 72Q28 62 45 60L46 55Q42 52 41 44C40 37 43 32 50 32Z" fill="#fffdf4" stroke="#7065c6" stroke-width="2"/>' },
    'Định tâm vững chãi': { scale: 1, svg: '<path d="M0 100L29 34L39 50L50 13L63 48L73 32L100 100Z" fill="#fffdf4" /><path d="M50 20L46 38L51 50M29 42L24 60M73 40L76 58" fill="none" stroke="#7065c6" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><g fill="#e2dbfa" stroke="#6b5cbc" stroke-width="1.4"><path d="M17 73C15 68 21 65 25 67C26 60 36 59 38 66C43 63 48 68 45 72C40 76 21 76 17 73Z"/><path d="M55 77C53 72 59 69 63 71C64 64 74 63 76 70C81 67 86 72 83 76C78 80 59 80 55 77Z"/></g>' },
    'Khơi sáng trực giác': { scale: 0.82, svg: '<path d="M50 44V16M42 46L28 24M58 46L72 24M36 52L18 42M64 52L82 42" fill="none" stroke="#fffdf4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 56a12 12 0 0 1 24 0Z" fill="#fffdf4" /><path d="M16 70C12 58 28 54 32 62C36 52 50 58 44 66M84 70C88 58 72 54 68 62C64 52 50 58 56 66M16 70q18 8 34 2q16 6 34-2" fill="none" stroke="#fffdf4" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' },
    'Chánh niệm, trọn vẹn hiện tại': { scale: 0.82, svg: '<ellipse cx="50" cy="52" rx="34" ry="36" fill="#fffdf4" opacity=".3"/><g fill="#fff" fill-opacity=".3" stroke="#fff" stroke-opacity=".75" stroke-width=".8"><path d="M50 80C24 84 12 70 9 52C30 48 46 62 50 80ZM50 80C76 84 88 70 91 52C70 48 54 62 50 80Z"/><path d="M50 80C28 70 20 50 22 32C42 40 52 60 50 80ZM50 80C72 70 80 50 78 32C58 40 48 60 50 80Z"/><path d="M50 80C34 60 34 34 50 16C66 34 66 60 50 80Z"/></g><circle cx="50" cy="38" r="6.5" fill="#fffdf4"/><path d="M50 45C43 45 41 51 39 62L33 72C25 73 25 81 34 80Q42 79 50 76Q58 79 66 80C75 81 75 73 67 72L61 62C59 51 57 45 50 45Z" fill="#fffdf4" />' },
};
let benefitSvgSeq = 0; // id riêng cho từng badge, tránh trùng gradient

function generateBenefitSVG(groupClass, name) {
    const colors = { emotional: ['#f2c352', '#ee9a68'], physical: ['#5fc48a', '#5aaed0'], core: ['#667eea', '#764ba2'] };
    const [from, to] = colors[groupClass] || colors.core;
    const art = BENEFIT_ART[name] || { scale: 1, svg: '' };
    const id = 'bf' + (++benefitSvgSeq);
    const pebble = 'M50 8C75 10 95 30 90 65C85 90 40 95 15 75C-5 50 15 10 50 8Z';
    const inner = 'translate(4.5 4.5) scale(.91)';
    return `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
            <clipPath id="${id}c"><path d="${pebble}" transform="${inner}"/></clipPath>
        </defs>
        <path d="${pebble}" fill="url(#${id})"/>
        <g clip-path="url(#${id}c)"><g transform="translate(50 50) scale(${art.scale}) translate(-50 -50)">${art.svg}</g></g>
        <path d="${pebble}" transform="${inner}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".85"/>
    </svg>`;
}

// Hàm gom nhóm Badge theo "group"
function groupBy(array, key) {
    return array.reduce((result, currentValue) => {
        (result[currentValue[key]] = result[currentValue[key]] || []).push(currentValue);
        return result;
    }, {});
}

// ==========================================
// UNIVERSAL CONTEXTUAL MODAL (DẤU ẤN HÀNH TRÌNH ĐỘNG)
// ==========================================

window.openCategoryModal = function(type, targetName = null) {
    const modalTitle = document.getElementById('universal-modal-title');
    const trophyGrid = document.getElementById('trophy-grid');
    const detailBox = document.getElementById('trophy-detail-box');
    const modal = document.getElementById('trophy-modal');
    
    let html = '';
    const history = JSON.parse(localStorage.getItem('zenPracticeHistory')) || [];

    // Reset lại Box chi tiết hiển thị mặc định
    detailBox.innerHTML = `
        <div id="trophy-detail-icon" style="width: 100px; height: 100px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: transparent;">
            <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#f0f2f1" stroke="#eae3d5" stroke-width="2" stroke-dasharray="4 4"/></svg>
        </div>
        <div>
            <div id="trophy-detail-name" style="font-size: 16px; font-weight: 700; color: #2c4a3e;">Chạm để khám phá</div>
            <div id="trophy-detail-desc" style="font-size: 13px; color: #666; margin-top: 4px;">Chọn một dấu ấn bên dưới để xem thành tựu bạn đã đạt được trên hành trình.</div>
        </div>
    `;

    // -----------------------------------------------------
    // 1. MỞ DẤU ẤN THỜI GIAN
    // -----------------------------------------------------
    if (type === 'time') {
        modalTitle.innerHTML = 'Dấu ấn Thời gian';
        let totalMinutes = 0;
        history.forEach(r => totalMinutes += (parseInt(r.duration) || 0));
        const totalHours = totalMinutes / 60;

        const groupedBadges = groupBy(BADGE_CATALOG, 'group');
        for (const groupName in groupedBadges) {
            html += `<div class="trophy-group-title">${groupName}</div><div class="trophy-badges-container">`;
            groupedBadges[groupName].forEach(badge => {
                const isUnlocked = totalHours >= badge.id;
                const lockedClass = isUnlocked ? '' : 'trophy-locked';
                const svgIcon = generateBadgeSVG(badge.id); 
                
                // Truyền data ngầm qua data-attributes, tránh lỗi chuỗi nháy đơn
                html += `
                    <div class="trophy-badge-item ${lockedClass}" 
                         data-name="${badge.name}"
                         data-desc="${badge.desc}"
                         data-unlocked="${isUnlocked}"
                         onclick="viewDynamicDetail(this)">
                        ${svgIcon}
                    </div>
                `;
            });
            html += `</div>`;
        }
    } 
    
    // -----------------------------------------------------
    // 2. MỞ DẤU ẤN KIÊN ĐỊNH (STREAK)
    // -----------------------------------------------------
    else if (type === 'streak') {
        modalTitle.innerHTML = 'Dấu ấn Kiên định';
        
        let weekStarts = new Set();
        history.forEach(r => {
            let d = new Date(r.isoDate || r.timestamp);
            let day = d.getDay();
            let diff = d.getDate() - day + (day === 0 ? -6 : 1);
            weekStarts.add(new Date(d.setDate(diff)).setHours(0,0,0,0));
        });
        let sortedWeeks = Array.from(weekStarts).sort((a, b) => b - a);
        let longestStreak = 0, tempLongest = 0;
        if (sortedWeeks.length > 0) {
            longestStreak = 1; tempLongest = 1;
            for (let i = 0; i < sortedWeeks.length - 1; i++) {
                if (sortedWeeks[i] - sortedWeeks[i+1] === 7 * 24 * 60 * 60 * 1000) {
                    tempLongest++;
                    if (tempLongest > longestStreak) longestStreak = tempLongest;
                } else tempLongest = 1;
            }
        }

        const groupedStreaks = groupBy(STREAK_CATALOG, 'group');
        for (const groupName in groupedStreaks) {
            html += `<div class="trophy-group-title">${groupName}</div><div class="trophy-badges-container">`;
            groupedStreaks[groupName].forEach(badge => {
                const isUnlocked = longestStreak >= badge.id;
                const lockedClass = isUnlocked ? '' : 'trophy-locked';
                const svgIcon = generateStreakSVG(badge.id);
                
                html += `
                    <div class="trophy-badge-item ${lockedClass}" 
                         data-name="${badge.name}"
                         data-desc="${badge.desc}"
                         data-unlocked="${isUnlocked}"
                         onclick="viewDynamicDetail(this)">
                        ${svgIcon}
                    </div>
                `;
            });
            html += `</div>`;
        }
    }

    // -----------------------------------------------------
    // 3. MỞ THÀNH QUẢ (BENEFITS)
    // -----------------------------------------------------
    else if (type === 'benefit') {
        modalTitle.innerHTML = 'Thành quả Thiền tập';
        
        let benefitCounts = {};
        history.forEach(r => {
            if (r.benefits) r.benefits.forEach(b => benefitCounts[b] = (benefitCounts[b] || 0) + 1);
        });

        BENEFITS_CONFIG.forEach(category => {
            html += `<div class="trophy-group-title">${category.categoryTitle}</div><div class="trophy-badges-container">`;
            
            category.items.forEach(item => {
                const count = benefitCounts[item.value] || 0;
                
                const isUnlocked = count >= 100;
                const look = count > 0 ? benefitLook(count) : { cls: 'trophy-locked', opacity: 1 };
                
                const svgIcon = generateBenefitSVG(item.groupClass, item.value);
                
                // Cập nhật text hiển thị tiến độ
                const desc = `${count >= 100 ? `Viên mãn · ${count} lần` : `Tiến độ: ${count}/100 lần`}.<br>Bạn đã tìm thấy sự ${item.value.toLowerCase()} thông qua các buổi thiền định.`;
                
                html += `
                    <div class="trophy-badge-item ${look.cls}" style="width: 64px; height: 64px; opacity: ${look.opacity};"
                         data-name="${item.value}"
                         data-desc="${desc}"
                         data-started="${count > 0}"
                         data-unlocked="${isUnlocked}"
                         onclick="viewDynamicDetail(this)">
                        ${svgIcon}
                    </div>
                `;
            });
            html += `</div>`;
        });
    }

    trophyGrid.innerHTML = html;
    modal.classList.remove('hidden');
    document.body.classList.add('no-scroll'); document.documentElement.classList.add('no-scroll');
    // =====================================
    // LOGIC FOCUS & TỰ ĐỘNG CUỘN ĐẾN BADGE
    // =====================================
    if (targetName) {
        // Đợi 50ms để DOM kịp in toàn bộ các badge mới ra màn hình
        setTimeout(() => {
            const targetBadge = trophyGrid.querySelector(`[data-name="${targetName}"]`);
            if (targetBadge) {
                // 1. Giả lập một cú chạm để thông tin nhảy lên Box chi tiết phía trên
                viewDynamicDetail(targetBadge);
                
                // 2. Tự động cuộn danh sách (lưới) đến đúng vị trí của Badge này
                targetBadge.scrollIntoView({ behavior: 'smooth', block: 'center' });
                
                // 3. Hiệu ứng nhịp đập (Pulse) nhẹ để người dùng biết mắt cần nhìn vào đâu
                targetBadge.style.transform = 'scale(1.15)';
                setTimeout(() => { targetBadge.style.transform = 'none'; }, 400);
            }
        }, 50);
    }
}

// Hàm render dữ liệu Động lấy trực tiếp từ phần tử HTML bị bấm
window.viewDynamicDetail = function(element) {
    const name = element.getAttribute('data-name');
    const desc = element.getAttribute('data-desc');
    const isUnlocked = element.getAttribute('data-unlocked') === 'true';
    
    // Tuyệt chiêu: Lấy thẳng cái hình SVG trong danh sách đắp lên Box chi tiết
    const svgContent = element.innerHTML; 

    const detailIcon = document.getElementById('trophy-detail-icon');
    const detailName = document.getElementById('trophy-detail-name');
    const detailDesc = document.getElementById('trophy-detail-desc');

    detailIcon.innerHTML = svgContent;
    // Hủy bỏ bộ lọc xám (grayscale) để dù chưa mở khóa, Box chi tiết vẫn hiện FULL màu
    detailIcon.style.filter = 'none'; 
    
    detailName.innerText = name;
    
    if (isUnlocked) {
        detailName.style.color = "#2c4a3e";
        detailDesc.innerHTML = `<b>Thành tựu của bạn:</b><br> ${desc}`;
    } else {
        detailName.style.color = "#888";
        const status = element.getAttribute('data-started') === 'true' ? 'Đang dần khai mở' : 'Chưa mở khóa';
        detailDesc.innerHTML = `<b>${status}:</b><br> ${desc}`;
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const btnClose = document.getElementById('btn-close-trophy');
    const modal = document.getElementById('trophy-modal');

    if (btnClose && modal) {
        btnClose.addEventListener('click', () => {
            modal.classList.add('hidden');
            document.body.classList.remove('no-scroll'); document.documentElement.classList.remove('no-scroll');
        });
    }
});

function goToPractice() {
    switchTab(2);
    document.querySelector('#tab2 .practice-dashboard')
        .scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ===== NGHE THỬ ÂM THANH NỀN (15 giây, nhỏ dần ở cuối) =====
const previewPlayer = new Audio();
let previewTimers = [];

function stopSoundPreview() {
    previewTimers.forEach(clearTimeout);
    previewTimers = [];
    previewPlayer.pause();
    const btn = document.getElementById("btn-preview-sound");
    if (btn) btn.setAttribute("aria-pressed", "false");
}

function toggleSoundPreview() {
    const btn = document.getElementById("btn-preview-sound");
    if (btn.getAttribute("aria-pressed") === "true") return stopSoundPreview();
    if (isPracticing) return;

    previewPlayer.src = document.getElementById("bg-music").value;
    previewPlayer.volume = 0.8;
    btn.setAttribute("aria-pressed", "true");
    previewPlayer.play().catch(() => stopSoundPreview());

    // iPhone không cho chỉnh volume bằng code, khi đó nhạc chỉ dừng lại
    for (let step = 1; step <= 8; step++) {
        previewTimers.push(setTimeout(() => { previewPlayer.volume = 0.8 * (1 - step / 8); }, 13000 + step * 230));
    }
    previewTimers.push(setTimeout(stopSoundPreview, 15000));
}

previewPlayer.addEventListener("ended", stopSoundPreview);
document.getElementById("bg-music").addEventListener("change", stopSoundPreview);
document.getElementById("mode-guided").addEventListener("click", stopSoundPreview);

// ===== FOCUS MODE: màn hình thiền toàn màn hình =====
let wakeLock = null;

function keepScreenOn() {
    if (!navigator.wakeLock) return;
    navigator.wakeLock.request("screen").then(lock => {
        wakeLock = lock;
        if (!isPracticing) releaseScreen();
    }).catch(() => {});
}

function releaseScreen() {
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
}

function startFocus() {
    if (isPracticing) return;
    // Chờ data.json tải xong mới cho bắt đầu bài có chỉ dẫn
    const guided = document.getElementById("mode-guided").classList.contains("active");
    if (guided && !(siteData && siteData.guided_meditations)) return;

    document.getElementById("focus-overlay").classList.remove("hidden");
    document.body.classList.add("no-scroll");
    document.documentElement.classList.add("no-scroll");
    history.pushState({ focus: true }, "");
    togglePractice();
    keepScreenOn();
}

function closeFocus() {
    releaseScreen();
    const overlay = document.getElementById("focus-overlay");
    if (overlay.classList.contains("hidden")) return;
    overlay.classList.add("hidden");
    document.getElementById("end-confirm").classList.add("hidden");
    document.body.classList.remove("no-scroll");
    document.documentElement.classList.remove("no-scroll");
    if (history.state && history.state.focus) history.back();
}

function askToEnd() {
    if (skipClosingVoice) return skipClosingVoice(); // Ngắt lời kết: hiện bảng ngay
    document.getElementById("end-confirm-text").innerText = elapsedTime >= 120
        ? "Bạn muốn kết thúc buổi thiền?"
        : "Buổi tập chưa đủ 2 phút nên sẽ không được lưu. Bạn vẫn muốn kết thúc?";
    document.getElementById("end-confirm").classList.remove("hidden");
}

document.getElementById("btn-end-practice").addEventListener("click", askToEnd);
document.getElementById("btn-continue").addEventListener("click", () => {
    document.getElementById("end-confirm").classList.add("hidden");
});
document.getElementById("btn-confirm-end").addEventListener("click", () => {
    document.getElementById("end-confirm").classList.add("hidden");
    if (isPracticing) togglePractice();
});

// Hết giờ trong lúc đang hỏi thì ẩn hộp hỏi
new MutationObserver(() => {
    if (!document.body.classList.contains("practicing")) document.getElementById("end-confirm").classList.add("hidden");
}).observe(document.body, { attributes: true, attributeFilter: ["class"] });

// Nút Back trên điện thoại: hỏi lại, không thoát ngang
window.addEventListener("popstate", () => {
    if (isPracticing || skipClosingVoice) {
        history.pushState({ focus: true }, "");
        askToEnd();
    } else {
        closeFocus();
    }
});

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && isPracticing) keepScreenOn();
});

// ===== LỜI DẪN: đồng hồ và bảng ghi nhận chờ lời nói kết thúc =====
let timerPaused = false;
let transitionTimeout = null;
let skipClosingVoice = null;

// Phát lời dẫn, gọi done đúng 1 lần khi: đọc xong, bị ngắt, bị chặn hoặc quá thời gian chờ
function playThen(voice, maxWait, done) {
    let finished = false;
    const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(guard);
        voice.removeEventListener("ended", finish);
        voice.removeEventListener("pause", finish);
        done();
    };
    const guard = setTimeout(finish, maxWait);
    voice.addEventListener("ended", finish);
    voice.addEventListener("pause", finish);
    voice.currentTime = 0;
    const playing = voice.play();
    if (playing) playing.catch(finish);
    return finish;
}

function finishWithVoice() {
    // Lưu trước để không mất buổi tập nếu đóng trang giữa chừng
    saveMeditationSession([]);
    const history = JSON.parse(localStorage.getItem("zenPracticeHistory")) || [];
    editingRecordId = history[history.length - 1].id;

    updateTimerDisplay(0);
    document.getElementById("breath-status").innerText = "Buổi thiền đã hoàn tất";
    document.getElementById("audio-hint").classList.add("fade-out");
    document.getElementById("screen-off-hint").classList.add("fade-out");
    document.getElementById("pacing-bars-container").classList.add("fade-out");

    const openModal = () => {
        if (!skipClosingVoice) return;
        skipClosingVoice = null;
        voiceEnd.pause();
        showCompletionModal(true);
    };
    let voiceTimer = null;
    skipClosingVoice = () => { clearTimeout(voiceTimer); openModal(); };
    voiceTimer = setTimeout(() => {
        playThen(voiceEnd, 40000, openModal);
    }, 2000);
}

/* ==========================================================================
   TAB 3: RECAP HÀNH TRÌNH CỦA RIÊNG BẠN
   ========================================================================== */
function renderRecap() {
    const card = document.getElementById('recap-card');
    if (!card) return;
    const history = JSON.parse(localStorage.getItem('zenPracticeHistory')) || [];

    if (!history.length) {
        card.innerHTML = `
            <h2 class="recap-title">Hành trình của riêng bạn</h2>
            <p>Trang đầu tiên vẫn còn để trống. Chỉ cần vài phút ngồi yên, câu chuyện của bạn sẽ bắt đầu.</p>
            <button type="button" class="zen-link" onclick="goToPractice()">Bắt đầu buổi thiền đầu tiên</button>`;
        return;
    }

    let firstTime = Infinity, totalMinutes = 0;
    const hourCounts = new Array(24).fill(0);
    const benefitCounts = {};
    history.forEach(record => {
        const date = new Date(record.isoDate || record.id);
        firstTime = Math.min(firstTime, date.getTime());
        hourCounts[date.getHours()]++;
        totalMinutes += parseInt(record.duration) || 0;
        (record.benefits || []).forEach(b => {
            // Chỉ đếm lợi ích trong danh mục (bỏ ghi chú lưu tự động)
            if (BENEFIT_COLOR_MAP[b]) benefitCounts[b] = (benefitCounts[b] || 0) + 1;
        });
    });

    const first = new Date(firstTime);
    const firstText = `${first.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ngày ${first.getDate()}/${first.getMonth() + 1}/${first.getFullYear()}`;

    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const totalText = hours ? `${hours} giờ${mins ? ` ${mins} phút` : ''}` : `${mins} phút`;

    const topHours = hourCounts
        .map((count, hour) => ({ hour, count }))
        .filter(item => item.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 3)
        .map(item => `<strong>${item.hour} giờ</strong>`);
    const hoursText = topHours.length > 1
        ? `${topHours.slice(0, -1).join(', ')} và ${topHours[topHours.length - 1]}`
        : topHours[0];

    // Mạch tuần dài nhất: lấy đúng số Dashboard đã tính
    const longestStreak = document.getElementById('dash-longest-streak').textContent;

    // Viên đá thành quả giống ô Thống kê, xếp từ nhiều đến ít
    const pebbles = Object.entries(benefitCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => {
            const look = benefitLook(count);
            return `<button type="button" class="recap-pebble" title="${name}" aria-label="${name}: ${count} lần" onclick="openCategoryModal('benefit', '${name}')">
                <span class="recap-pebble-art ${look.cls}" style="opacity: ${look.opacity}">${generateBenefitSVG(BENEFIT_COLOR_MAP[name], name)}</span>
                <span class="recap-pebble-count ${count >= 100 ? 'is-full' : ''}">${benefitTag(count)}</span>
            </button>`;
        })
        .join('');

    card.innerHTML = `
        <h2 class="recap-title">Hành trình của riêng bạn</h2>
        <p class="recap-opening"><strong>${firstText}</strong> <span class="ln">đó là khoảnh khắc bạn bắt đầu</span> <span class="ln">ngồi xuống và lắng nghe</span> <span class="ln">hơi thở của chính mình.</span></p>
        <p><span class="ln">Từ lúc đó, bạn đã <strong>${history.length} lần</strong> thiền tập:</span> <span class="ln">tổng cộng <strong>${totalText}</strong> tĩnh lặng,</span> <span class="ln">trung bình <strong>${Math.round(totalMinutes / history.length)} phút</strong> mỗi lần.</span></p>
        <p><span class="ln">Mạch tuần dài nhất của bạn là</span> <span class="ln"><strong>${longestStreak} tuần</strong>.</span> <span class="ln">Mỗi tuần đến là lại thêm một nhịp</span> <span class="ln">cho mạch dài ấy.</span></p>
        <p><span class="ln">Bạn thường dành cho mình</span> <span class="ln">khoảng lặng yêu thích vào lúc</span> <span class="ln">${hoursText}.</span></p>
        ${pebbles
            ? `<p><span class="ln">Hãy nhìn xem những viên đá</span> <span class="ln">thành quả của bạn đang dần sáng lên</span> <span class="ln">qua từng giờ thiền tập:</span></p><div class="recap-pebbles">${pebbles}</div>`
            : '<p>Những viên đá thành quả đang chờ được thắp sáng. Sau buổi thiền tới, hãy ghi lại điều bạn cảm nhận được.</p>'}
        <div class="recap-closing">
            <p><span class="ln">Cảm ơn bạn đã đặt những bước chân</span> <span class="ln">tỉnh thức nơi này, để nuôi dưỡng</span> <span class="ln">an nhiên, tĩnh tại và sự sáng suốt</span> <span class="ln">trong từng nhịp thở.</span></p>
            <svg class="recap-feather" viewBox="0 0 64 64" aria-hidden="true">
                <path class="vane" d="M57 6C40 7 24 16 19 33c-2 6-1 11-3 17l9-4c9-1 17-6 21-13l-8 1c8-3 13-8 15-15l-7 2c6-4 10-9 11-15z"/>
                <path class="spine" d="M7 59C16 45 29 29 50 13"/>
            </svg>
        </div>`;
}

// ===== MODAL DÙNG CHUNG =====
// danger: nút giữ lại nổi bật, nút xóa viền đỏ đất. okText = null: chỉ có nút Đóng
function zenModal(title, message, okText, onOk, cancelText = "Đóng", onCancel, danger = false) {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay zen-modal";
    overlay.innerHTML = `<div class="modal-content" role="dialog" aria-modal="true"><h3 class="modal-title"></h3><p></p><div class="zen-actions"></div></div>`;
    overlay.querySelector("h3").textContent = title;
    overlay.querySelector("p").textContent = message;
    const add = (text, cls, action) => {
        const btn = Object.assign(document.createElement("button"), { type: "button", textContent: text, className: "zen-btn " + cls });
        btn.onclick = () => { overlay.remove(); action?.(); };
        overlay.querySelector(".zen-actions").appendChild(btn);
    };
    if (okText && !danger) add(okText, "", onOk);
    add(cancelText, okText && !danger ? "zen-outline" : "", onCancel);
    if (okText && danger) add(okText, "zen-danger", onOk);
    overlay.onclick = e => { if (e.target === overlay) overlay.remove(); };
    document.body.appendChild(overlay);
}
window.alert = message => zenModal("Thông báo", message);

// Sửa buổi tập cũ: nút phụ là "Hủy"; buổi mới: "Để sau"
new MutationObserver(() => {
    document.getElementById('btn-skip-modal').textContent = editingRecordId ? "Hủy" : "Để sau";
}).observe(document.getElementById('completion-modal'), { attributes: true, attributeFilter: ['class'] });
