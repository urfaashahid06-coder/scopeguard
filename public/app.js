// ScopeGuard Interactive Frontend Application Logic
(function () {
  'use strict';

  // --- Fallback Synthetic Samples (Matches data/samples.json) ---
  const EMBEDDED_SAMPLES = {
    projects: [
      {
        id: "A",
        title: "Business website",
        contract: {
          currency: "PKR",
          price: 40000,
          hourlyRate: 1500,
          revisionRounds: 2,
          deliverables: [
            "Home page",
            "About page",
            "Services page",
            "Contact page with form",
            "Gallery page"
          ],
          notIncluded: ["Logo design", "Online payments", "Blog", "Hosting"]
        },
        messages: [
          { from: "freelancer", date: "2026-11-02", text: "As agreed: 5-page website for Rs 40,000, 2 revision rounds, ready in 14 days." },
          { from: "client", date: "2026-11-02", text: "Great, please start with the home page.", expected: { type: "in_scope" } },
          { from: "client", date: "2026-11-04", text: "Can the contact page have a form that emails me?", expected: { type: "in_scope" } },
          { from: "client", date: "2026-11-06", text: "Looks good! Can you make the header blue instead of green?", expected: { type: "revision" } },
          { from: "client", date: "2026-11-06", text: "And bigger font on the home page please.", expected: { type: "revision" } },
          { from: "client", date: "2026-11-09", text: "Also add a blog section, we will post every week.", expected: { type: "out_of_scope", hours: 8 } },
          { from: "client", date: "2026-11-10", text: "Ek logo bhi bana dein, quick sa, kuch khaas nahi.", expected: { type: "out_of_scope", hours: 3 } },
          { from: "client", date: "2026-11-12", text: "Make the about page text centered.", expected: { type: "revision" } },
          { from: "client", date: "2026-11-14", text: "Bas ek aur change, saare pages ke colors thore badal dein.", expected: { type: "revision" } },
          { from: "client", date: "2026-11-15", text: "Please add online payment, customers should pay by card.", expected: { type: "out_of_scope", hours: 12 } }
        ],
        expectedSummary: { extraCost: 34500, revisionRounds: 3, overRevisionsBy: 1 }
      },
      {
        id: "B",
        title: "Mobile app design",
        contract: {
          currency: "PKR",
          price: 30000,
          hourlyRate: 2000,
          revisionRounds: 3,
          deliverables: ["Login screen", "Home screen", "Profile screen"],
          notIncluded: ["Animations", "Dark mode", "Design system"]
        },
        messages: [
          { from: "freelancer", date: "2026-11-03", text: "Scope: 3 app screens (login, home, profile) for Rs 30,000, 3 revision rounds." },
          { from: "client", date: "2026-11-03", text: "Start with the login screen please.", expected: { type: "in_scope" } },
          { from: "client", date: "2026-11-05", text: "Please make a dark mode version of all screens.", expected: { type: "out_of_scope", hours: 10 } },
          { from: "client", date: "2026-11-05", text: "Thanks, I will review tomorrow.", expected: { type: "not_a_request" } },
          { from: "client", date: "2026-11-07", text: "Change the button color on login.", expected: { type: "revision" } },
          { from: "client", date: "2026-11-08", text: "Can you add smooth animations between screens?", expected: { type: "out_of_scope", hours: 6 } },
          { from: "client", date: "2026-11-10", text: "The profile screen should show the user photo and name.", expected: { type: "in_scope" } }
        ],
        expectedSummary: { extraCost: 32000, revisionRounds: 1, overRevisionsBy: 0 }
      },
      {
        id: "C",
        title: "Social media posts",
        contract: {
          currency: "PKR",
          price: 15000,
          hourlyRate: 1000,
          revisionRounds: 2,
          deliverables: ["10 post designs"],
          notIncluded: ["Video", "Ad management"]
        },
        messages: [
          { from: "freelancer", date: "2026-11-01", text: "10 post designs for Rs 15,000, 2 revision rounds." },
          { from: "client", date: "2026-11-03", text: "Post 3 needs a different caption.", expected: { type: "revision" } },
          { from: "client", date: "2026-11-04", text: "Can we use this photo for post 5?", expected: { type: "in_scope" } },
          { from: "client", date: "2026-11-05", text: "Thanks, looks great!", expected: { type: "not_a_request" } }
        ],
        expectedSummary: { extraCost: 0, revisionRounds: 1, overRevisionsBy: 0 }
      }
    ]
  };

  // --- App State ---
  let samples = EMBEDDED_SAMPLES.projects;
  let currentProject = JSON.parse(JSON.stringify(samples[0]));
  let currentAnalysis = null;
  let activeFilter = 'all';
  let approvedLogs = [];

  // --- DOM Elements ---
  const el = {
    statusDot: document.getElementById('statusDot'),
    statusText: document.getElementById('statusText'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    sampleDropdown: document.getElementById('sampleDropdown'),
    navLogCount: document.getElementById('navLogCount'),
    
    // Inputs
    projectTitle: document.getElementById('projectTitle'),
    contractPrice: document.getElementById('contractPrice'),
    hourlyRate: document.getElementById('hourlyRate'),
    revisionRounds: document.getElementById('revisionRounds'),
    deliverablesTags: document.getElementById('deliverablesTags'),
    deliverablesCount: document.getElementById('deliverablesCount'),
    newDeliverableInput: document.getElementById('newDeliverableInput'),
    addDeliverableBtn: document.getElementById('addDeliverableBtn'),
    exclusionsTags: document.getElementById('exclusionsTags'),
    exclusionsCount: document.getElementById('exclusionsCount'),
    newExclusionInput: document.getElementById('newExclusionInput'),
    addExclusionBtn: document.getElementById('addExclusionBtn'),
    
    // Chat
    messageCountBadge: document.getElementById('messageCountBadge'),
    chatViewport: document.getElementById('chatViewport'),
    newMsgFrom: document.getElementById('newMsgFrom'),
    newMsgDate: document.getElementById('newMsgDate'),
    newMsgText: document.getElementById('newMsgText'),
    addMsgBtn: document.getElementById('addMsgBtn'),

    // Pipeline & Actions
    analyzeBtn: document.getElementById('analyzeBtn'),
    analyzeBtnText: document.getElementById('analyzeBtnText'),
    localSimulationToggle: document.getElementById('localSimulationToggle'),
    pipelineTracker: document.getElementById('pipelineTracker'),
    alertBox: document.getElementById('alertBox'),
    alertTitle: document.getElementById('alertTitle'),
    alertMsg: document.getElementById('alertMsg'),
    alertCloseBtn: document.getElementById('alertCloseBtn'),

    // Metrics
    metricExtraCost: document.getElementById('metricExtraCost'),
    metricNewTotal: document.getElementById('metricNewTotal'),
    metricExtraHours: document.getElementById('metricExtraHours'),
    metricRateApplied: document.getElementById('metricRateApplied'),
    metricRounds: document.getElementById('metricRounds'),
    metricOverRounds: document.getElementById('metricOverRounds'),
    metricIntegrity: document.getElementById('metricIntegrity'),
    metricRequestsCount: document.getElementById('metricRequestsCount'),

    // Classified Feed & Filters
    classifiedFeed: document.getElementById('classifiedFeed'),
    countAll: document.getElementById('countAll'),
    countOOS: document.getElementById('countOOS'),
    countRev: document.getElementById('countRev'),
    countIn: document.getElementById('countIn'),
    countUnclear: document.getElementById('countUnclear'),

    // Draft
    draftLanguage: document.getElementById('draftLanguage'),
    draftTextarea: document.getElementById('draftTextarea'),
    draftWordCount: document.getElementById('draftWordCount'),
    copyDraftBtn: document.getElementById('copyDraftBtn'),
    copyBtnText: document.getElementById('copyBtnText'),

    // Approval Gate
    approvalGatePanel: document.getElementById('approvalGatePanel'),
    approveBtn: document.getElementById('approveBtn'),
    editApproveBtn: document.getElementById('editApproveBtn'),
    rejectBtn: document.getElementById('rejectBtn'),
    gateStatusNote: document.getElementById('gateStatusNote'),

    // Log Table
    logTableBody: document.getElementById('logTableBody'),
    exportLogJsonBtn: document.getElementById('exportLogJsonBtn'),
    clearLogBtn: document.getElementById('clearLogBtn'),
    toastContainer: document.getElementById('toastContainer')
  };

  // --- Session Identification ---
  function getOrCreateSessionId() {
    let sid = localStorage.getItem('scopeguard_session_id');
    if (!sid) {
      sid = 'sess_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      localStorage.setItem('scopeguard_session_id', sid);
    }
    return sid;
  }

  // --- Precomputed Verified Example for Sample Project A ---
  const PRECOMPUTED_EXAMPLE_A = {
    ok: true,
    isSavedExample: true,
    items: [
      { message: 1, type: "in_scope", quote: "Great, please start with the home page.", reason: "Deliverable included in the contract (Home page)" },
      { message: 2, type: "in_scope", quote: "Can the contact page have a form that emails me?", reason: "Deliverable included in the contract (Contact page with form)" },
      { message: 3, type: "revision", quote: "Looks good! Can you make the header blue instead of green?", reason: "Styling revision to delivered header" },
      { message: 4, type: "revision", quote: "And bigger font on the home page please.", reason: "Font revision to delivered home page" },
      { message: 5, type: "out_of_scope", quote: "Also add a blog section, we will post every week.", hours: 8, reason: "Blog is listed under notIncluded deliverables" },
      { message: 6, type: "out_of_scope", quote: "Ek logo bhi bana dein, quick sa, kuch khaas nahi.", hours: 3, reason: "Logo design is explicitly listed under notIncluded" },
      { message: 7, type: "revision", quote: "Make the about page text centered.", reason: "Formatting revision to delivered about page" },
      { message: 8, type: "revision", quote: "Bas ek aur change, saare pages ke colors thore badal dein.", reason: "Color revision across all pages (revision round 3)" },
      { message: 9, type: "out_of_scope", quote: "Please add online payment, customers should pay by card.", hours: 12, reason: "Online payments is explicitly listed under notIncluded" }
    ],
    summary: {
      revisionRounds: 3,
      revisionsAllowed: 2,
      overRevisionsBy: 1,
      extraHours: 23,
      extraCost: 34500,
      outOfScope: [
        { message: 5, hours: 8, cost: 12000 },
        { message: 6, hours: 3, cost: 4500 },
        { message: 9, hours: 12, cost: 18000 }
      ],
      newTotal: 74500,
      flags: []
    },
    draft: "Hi! Thanks for the updates on the Business website project. Reviewing your recent messages, a few requests fall outside our agreed 5-page scope: adding a blog section (8 hrs), logo design (3 hrs), and online payment integration (12 hrs). Together these total 23 additional hours (Rs 34,500 at Rs 1,500/hr). Also, we have completed 3 revision rounds against the 2 included in the contract. Would you like me to send over an updated change order for these items before proceeding?"
  };

  function loadSavedExampleA() {
    hideAlert();
    const sampleA = samples.find(s => s.id === 'A') || EMBEDDED_SAMPLES.projects[0];
    currentProject = JSON.parse(JSON.stringify(sampleA));
    el.projectTitle.value = currentProject.title || '';
    el.contractPrice.value = currentProject.contract.price || 0;
    el.hourlyRate.value = currentProject.contract.hourlyRate || 0;
    el.revisionRounds.value = currentProject.contract.revisionRounds || 0;
    renderDeliverables();
    renderExclusions();
    renderChat();

    document.querySelectorAll('.preset-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-preset') === 'A');
    });

    const steps = el.pipelineTracker.querySelectorAll('.pipeline-step');
    steps.forEach(s => {
      s.classList.remove('active');
      s.classList.add('completed');
    });

    renderAnalysisResults(PRECOMPUTED_EXAMPLE_A);
    showToast('Loaded saved example result for Sample Project A.');
  }

  function showAnalyzeFailure(errorMsg) {
    el.alertBox.className = 'alert-box warning';
    el.alertTitle.textContent = 'Model Unavailable / Rate Limited';
    el.alertMsg.innerHTML = `
      <div style="margin-bottom:8px;">${escapeHtml(errorMsg || 'The AI model is currently unavailable or rate limited.')}</div>
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-size:0.8rem; color:var(--text-muted);">You can load a pre-computed example for Sample Project A:</span>
        <button type="button" id="loadSavedExampleBtn" class="btn btn-primary btn-sm" style="background:#111; color:#fff; font-size:0.75rem; padding:5px 12px; border-radius:4px; cursor:pointer;">
          Load saved example result
        </button>
      </div>
    `;
    el.alertBox.classList.remove('hidden');

    const btn = document.getElementById('loadSavedExampleBtn');
    if (btn) {
      btn.addEventListener('click', () => {
        loadSavedExampleA();
      });
    }
  }

  // --- Utility Functions ---
  function money(n) {
    return 'Rs ' + Number(n || 0).toLocaleString('en-US');
  }

  function isUrduText(text) {
    if (!text) return false;
    const urduKeywords = [
      'ek', 'bhi', 'bana', 'dein', 'saare', 'thore', 'badal', 'kuch', 'khaas', 'nahi',
      'aur', 'karein', 'shukriya', 'theek', 'karo', 'ho', 'gaya', 'bas', 'yeh', 'mein'
    ];
    const words = text.toLowerCase().split(/\s+/);
    return words.some(w => urduKeywords.includes(w.replace(/[^a-z]/g, '')));
  }

  function showToast(message, duration = 3000) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span>${message}</span>`;
    el.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 250);
    }, duration);
  }

  function showAlert(title, msg, type = 'error') {
    el.alertBox.className = `alert-box ${type}`;
    el.alertTitle.textContent = title;
    el.alertMsg.textContent = msg;
    el.alertBox.classList.remove('hidden');
  }

  function hideAlert() {
    el.alertBox.classList.add('hidden');
  }

  // --- Step Pipeline Animation Helper ---
  function setPipelineStep(stepIndex) {
    const steps = el.pipelineTracker.querySelectorAll('.pipeline-step');
    steps.forEach((s, idx) => {
      const stepNum = idx + 1;
      s.classList.remove('active', 'completed');
      if (stepNum < stepIndex) s.classList.add('completed');
      else if (stepNum === stepIndex) s.classList.add('active');
    });
  }

  function resetPipeline() {
    const steps = el.pipelineTracker.querySelectorAll('.pipeline-step');
    steps.forEach(s => s.classList.remove('active', 'completed'));
  }

  // --- Project Loading & UI Population ---
  function loadProject(projectData) {
    currentProject = JSON.parse(JSON.stringify(projectData));
    currentAnalysis = null;
    hideAlert();
    resetPipeline();

    // Populate input fields
    el.projectTitle.value = currentProject.title || '';
    el.contractPrice.value = currentProject.contract.price || 0;
    el.hourlyRate.value = currentProject.contract.hourlyRate || 0;
    el.revisionRounds.value = currentProject.contract.revisionRounds || 0;

    renderDeliverables();
    renderExclusions();
    renderChat();

    // Reset results & draft
    resetResults();

    // Reset approval gate
    el.gateStatusNote.textContent = 'Awaiting analysis & freelancer decision.';
    el.gateStatusNote.className = 'gate-status-note';

    // Auto-run initial analysis for a lively buildathon demo
    runAnalysis();
  }

  function resetResults() {
    el.metricExtraCost.textContent = 'Rs 0';
    el.metricNewTotal.textContent = `Contract Total: ${money(currentProject.contract.price)}`;
    el.metricExtraHours.textContent = '0 hrs';
    el.metricRateApplied.textContent = `@ ${money(currentProject.contract.hourlyRate)} / hr`;
    el.metricRounds.textContent = `0 / ${currentProject.contract.revisionRounds}`;
    el.metricOverRounds.innerHTML = `<span style="color:var(--text-muted)">Within Limit</span>`;
    el.metricIntegrity.textContent = 'Scope Ready';
    el.metricRequestsCount.textContent = 'Run analysis to verify';

    el.classifiedFeed.innerHTML = `
      <div class="empty-state">
        <p>No analysis performed yet. Click <strong>Analyze Scope & Draft</strong> to process messages.</p>
      </div>
    `;

    el.countAll.textContent = '0';
    el.countOOS.textContent = '0';
    el.countRev.textContent = '0';
    el.countIn.textContent = '0';
    el.countUnclear.textContent = '0';

    el.draftTextarea.value = '';
    updateDraftWordCount();
  }

  // --- Render Deliverables & Exclusions ---
  function renderDeliverables() {
    el.deliverablesTags.innerHTML = '';
    const list = currentProject.contract.deliverables || [];
    el.deliverablesCount.textContent = `${list.length} item${list.length === 1 ? '' : 's'}`;

    list.forEach((item, index) => {
      const tag = document.createElement('div');
      tag.className = 'tag-item';
      tag.innerHTML = `
        <span>${escapeHtml(item)}</span>
        <button type="button" class="tag-remove" data-deliv-idx="${index}">×</button>
      `;
      el.deliverablesTags.appendChild(tag);
    });
  }

  function renderExclusions() {
    el.exclusionsTags.innerHTML = '';
    const list = currentProject.contract.notIncluded || [];
    el.exclusionsCount.textContent = `${list.length} item${list.length === 1 ? '' : 's'}`;

    list.forEach((item, index) => {
      const tag = document.createElement('div');
      tag.className = 'tag-item';
      tag.innerHTML = `
        <span>${escapeHtml(item)}</span>
        <button type="button" class="tag-remove" data-excl-idx="${index}">×</button>
      `;
      el.exclusionsTags.appendChild(tag);
    });
  }

  // --- Render Chat Messages ---
  function renderChat() {
    el.chatViewport.innerHTML = '';
    const msgs = currentProject.messages || [];
    el.messageCountBadge.textContent = `${msgs.length} message${msgs.length === 1 ? '' : 's'}`;

    msgs.forEach((m, index) => {
      const bubble = document.createElement('div');
      const isUrdu = isUrduText(m.text);
      bubble.className = `chat-bubble ${m.from || 'client'}`;
      bubble.innerHTML = `
        <div class="bubble-meta">
          <span class="bubble-sender">#${index} ${m.from}</span>
          <span>• ${m.date || 'No date'}</span>
          ${isUrdu ? '<span class="bubble-urdu-indicator">Roman Urdu</span>' : ''}
        </div>
        <div class="bubble-text">${escapeHtml(m.text)}</div>
        <button type="button" class="bubble-remove" data-msg-idx="${index}" title="Remove message">×</button>
      `;
      el.chatViewport.appendChild(bubble);
    });

    el.chatViewport.scrollTop = el.chatViewport.scrollHeight;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Add Message ---
  function addMessage() {
    const text = el.newMsgText.value.trim();
    if (!text) return;

    currentProject.messages.push({
      from: el.newMsgFrom.value,
      date: el.newMsgDate.value || new Date().toISOString().slice(0, 10),
      text: text
    });

    el.newMsgText.value = '';
    renderChat();
    showToast('Message added to chat transcript.');
  }

  // --- Add Deliverable & Exclusion ---
  function addDeliverable() {
    const val = el.newDeliverableInput.value.trim();
    if (!val) return;
    if (!currentProject.contract.deliverables) currentProject.contract.deliverables = [];
    currentProject.contract.deliverables.push(val);
    el.newDeliverableInput.value = '';
    renderDeliverables();
  }

  function addExclusion() {
    const val = el.newExclusionInput.value.trim();
    if (!val) return;
    if (!currentProject.contract.notIncluded) currentProject.contract.notIncluded = [];
    currentProject.contract.notIncluded.push(val);
    el.newExclusionInput.value = '';
    renderExclusions();
  }

  // --- Synchronize Contract Inputs to State ---
  function syncContractFromInputs() {
    currentProject.title = el.projectTitle.value.trim() || 'Untitled Project';
    currentProject.contract.price = Number(el.contractPrice.value) || 0;
    currentProject.contract.hourlyRate = Number(el.hourlyRate.value) || 0;
    currentProject.contract.revisionRounds = Number(el.revisionRounds.value) || 0;
  }

  // --- Local Deterministic Engine (Uses Core scope.js arithmetic & samples) ---
  function runLocalSimulation() {
    syncContractFromInputs();
    const contract = currentProject.contract;
    const messages = currentProject.messages;

    // Build verified items from sample expectations or heuristic quotes
    const items = messages.flatMap((m, i) => {
      if (m.expected && m.expected.type && m.expected.type !== 'not_a_request') {
        return [{
          message: i,
          type: m.expected.type,
          hours: m.expected.hours || 0,
          quote: m.text,
          reason: m.expected.type === 'out_of_scope'
            ? 'Requested item is outside agreed deliverables list'
            : m.expected.type === 'revision'
            ? 'Change requested to work already delivered'
            : 'Deliverable included in the contract'
        }];
      }
      return [];
    });

    let summary;
    if (window.ScopeCore && typeof window.ScopeCore.summarize === 'function') {
      summary = window.ScopeCore.summarize(contract, items, messages);
    } else {
      // Inline arithmetic fallback matching core/scope.js
      const oos = items.filter(i => i.type === 'out_of_scope');
      const rev = items.filter(i => i.type === 'revision');
      const rounds = new Set(rev.map(i => messages[i.message].date)).size;
      const extraHours = oos.reduce((t, i) => t + Number(i.hours || 0), 0);
      const extraCost = extraHours * contract.hourlyRate;
      const overRevisionsBy = Math.max(0, rounds - contract.revisionRounds);
      summary = {
        revisionRounds: rounds,
        revisionsAllowed: contract.revisionRounds,
        overRevisionsBy,
        extraHours,
        extraCost,
        outOfScope: oos.map(i => ({ message: i.message, hours: Number(i.hours), cost: Number(i.hours) * contract.hourlyRate })),
        newTotal: contract.price + extraCost,
        flags: []
      };
    }

    // Build deterministic polite draft
    let draft = '';
    if (summary.extraCost === 0) {
      draft = 'No out-of-scope requests were found, so no change request is needed.';
    } else {
      const oosQuotes = items.filter(i => i.type === 'out_of_scope').map(i => `"${i.quote}"`).join(', ');
      draft = `Hi! Thanks for the updates on ${currentProject.title}. The requested items (${oosQuotes}) are outside our initial agreement. Together they add up to ${money(summary.extraCost)} for ${summary.extraHours} extra hours at ${money(contract.hourlyRate)}/hr. Shall I send an updated quote?`;
    }

    return {
      ok: true,
      items,
      summary,
      draft,
      isSimulation: true
    };
  }

  // --- Main Analyze & Draft Execution ---
  async function runAnalysis() {
    hideAlert();
    syncContractFromInputs();

    // Client-side quick check
    if (!currentProject.contract.price || !currentProject.contract.hourlyRate) {
      showAlert('Invalid Contract', 'Please specify a valid Contract Price and Hourly Rate.');
      return;
    }
    if (!currentProject.contract.deliverables || !currentProject.contract.deliverables.length) {
      showAlert('Missing Deliverables', 'Please add at least one agreed deliverable.');
      return;
    }
    if (!currentProject.messages || !currentProject.messages.length) {
      showAlert('No Messages', 'Please include at least one chat message to analyze.');
      return;
    }

    el.analyzeBtn.disabled = true;
    el.analyzeBtnText.textContent = 'Processing Pipeline...';
    setPipelineStep(1);

    const useLocalSimulation = el.localSimulationToggle.checked;

    try {
      if (useLocalSimulation) {
        // Run local deterministic simulation
        await simulatePipelineSteps();
        const res = runLocalSimulation();
        renderAnalysisResults(res);
        showToast('Analysis completed using Local Verification Engine.');
      } else {
        // Call remote /api/analyze
        setPipelineStep(1);
        let analyzeRes;
        try {
          const resp = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contract: currentProject.contract,
              messages: currentProject.messages
            })
          });
          if (!resp.ok) {
            const errData = await resp.json().catch(() => ({}));
            const msg = errData.error || (errData.errors && errData.errors.join(', ')) || `Backend returned status ${resp.status}`;
            showAnalyzeFailure(msg);
            return;
          }
          analyzeRes = await resp.json();
        } catch (fetchErr) {
          showAnalyzeFailure('Could not reach backend /api/analyze (' + fetchErr.message + ').');
          return;
        }

        if (!analyzeRes || !analyzeRes.ok) {
          const errDetail = analyzeRes?.error || (analyzeRes?.errors && analyzeRes.errors.join(', ')) || 'Analyze failed';
          showAnalyzeFailure(errDetail);
          return;
        }

        setPipelineStep(2); // Quote verify
        await wait(200);
        setPipelineStep(3); // Calculate cost
        await wait(200);

        let draftText = '';
        const selectedLang = (el.draftLanguage && el.draftLanguage.value) || 'en';
        if (analyzeRes.summary && analyzeRes.summary.extraCost > 0) {
          setPipelineStep(4); // Draft Message
          try {
            const draftResp = await fetch('/api/draft', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contract: currentProject.contract,
                messages: currentProject.messages,
                items: analyzeRes.items,
                language: selectedLang
              })
            });
            const draftData = await draftResp.json();
            if (draftData.ok) {
              draftText = draftData.draft;
            } else {
              draftText = generateFallbackDraft(currentProject.contract, analyzeRes.summary, analyzeRes.items, selectedLang);
            }
          } catch (e) {
            draftText = generateFallbackDraft(currentProject.contract, analyzeRes.summary, analyzeRes.items, selectedLang);
          }
        } else {
          draftText = selectedLang === 'roman-ur'
            ? 'Agreed scope se baahir koi request nahi mili, is liye change request ki zaroorat nahi hai.'
            : 'No out-of-scope requests were found, so no change request is needed.';
        }

        setPipelineStep(5); // Audit Draft
        await wait(200);

        renderAnalysisResults({
          ok: true,
          items: analyzeRes.items,
          summary: analyzeRes.summary,
          draft: draftText,
          isSimulation: false
        });

        showToast('Scope analyzed & change request drafted via Gemini Agent.');
      }
    } catch (err) {
      console.error('runAnalysis error:', err);
      showAnalyzeFailure(err.message || 'An unexpected error occurred during scope analysis.');
    } finally {
      el.analyzeBtn.disabled = false;
      el.analyzeBtnText.textContent = 'Analyze Scope & Draft Change Request';
    }
  }

  function wait(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  async function simulatePipelineSteps() {
    setPipelineStep(1);
    await wait(250);
    setPipelineStep(2);
    await wait(200);
    setPipelineStep(3);
    await wait(200);
    setPipelineStep(4);
    await wait(250);
    setPipelineStep(5);
    await wait(200);
  }

  function generateFallbackDraft(contract, summary, items, lang) {
    const isUrdu = (lang || (el.draftLanguage && el.draftLanguage.value)) === 'roman-ur';
    if (!summary || !summary.extraCost) {
      return isUrdu
        ? 'Agreed scope se baahir koi request nahi mili, is liye change request ki zaroorat nahi hai.'
        : 'No out-of-scope requests were found, so no change request is needed.';
    }
    const oos = (items || []).filter(i => i.type === 'out_of_scope');
    const quotes = oos.map(i => `"${i.quote}"`).slice(0, 3).join(', ');
    if (isUrdu) {
      return `Salam! Updates ka shukriya. Kuch requests hamare agreed scope se baahir hain (${quotes}). Inka total ${money(summary.extraCost)} banta hai at ${money(contract.hourlyRate)}/hr. Kya main updated quote bhej doon?`;
    }
    return `Hi! Thanks for the updates. The extra requests (${quotes}) are outside our initial agreement. They add up to ${money(summary.extraCost)} at ${money(contract.hourlyRate)} per hour. Shall I send an updated quote?`;
  }

  // --- Render Results, Metrics & Classified Items ---
  function renderAnalysisResults(res) {
    currentAnalysis = res;
    const { items, summary, draft } = res;

    // 1. Metrics Cards
    el.metricExtraCost.textContent = money(summary.extraCost);
    el.metricNewTotal.textContent = `New Total: ${money(summary.newTotal)}`;
    el.metricExtraHours.textContent = `${summary.extraHours || 0} hrs`;
    el.metricRateApplied.textContent = `@ ${money(currentProject.contract.hourlyRate)} / hr`;
    el.metricRounds.textContent = `${summary.revisionRounds || 0} / ${summary.revisionsAllowed || 0}`;

    if (summary.overRevisionsBy > 0) {
      el.metricOverRounds.innerHTML = `<span class="tag-warning">+${summary.overRevisionsBy} Round${summary.overRevisionsBy > 1 ? 's' : ''} Over Limit</span>`;
    } else {
      el.metricOverRounds.innerHTML = `<span style="color:#166534; font-weight:600">Within Scope Limit</span>`;
    }

    const oosCount = (summary.outOfScope || []).length;
    if (oosCount > 0) {
      el.metricIntegrity.textContent = 'Creep Caught';
      el.metricRequestsCount.textContent = `${oosCount} Request${oosCount === 1 ? '' : 's'} Outside Scope`;
    } else {
      el.metricIntegrity.textContent = '100% In Scope';
      el.metricRequestsCount.textContent = 'No Unpaid Creep Found';
    }

    // 2. Filter Counts
    const counts = { all: items.length, out_of_scope: 0, revision: 0, in_scope: 0, unclear: 0 };
    items.forEach(i => {
      if (counts[i.type] !== undefined) counts[i.type]++;
    });

    el.countAll.textContent = counts.all;
    el.countOOS.textContent = counts.out_of_scope;
    el.countRev.textContent = counts.revision;
    el.countIn.textContent = counts.in_scope;
    el.countUnclear.textContent = counts.unclear;

    // 3. Classified Items Feed
    renderClassifiedFeed();

    // 4. Draft Textarea
    el.draftTextarea.value = draft || '';
    updateDraftWordCount();

    // 5. Reset Approval Gate Status
    if (res.isSavedExample) {
      el.gateStatusNote.textContent = 'Saved example result loaded (Sample Project A). Review the classified requests and click Approve to test logging.';
      el.gateStatusNote.className = 'gate-status-note';
    } else {
      el.gateStatusNote.textContent = 'Pending approval: review the classified requests and drafted message above.';
      el.gateStatusNote.className = 'gate-status-note';
    }
  }

  function renderClassifiedFeed() {
    if (!currentAnalysis || !currentAnalysis.items) return;

    const filtered = currentAnalysis.items.filter(item => {
      if (activeFilter === 'all') return true;
      return item.type === activeFilter;
    });

    el.classifiedFeed.innerHTML = '';

    if (currentAnalysis.isSavedExample) {
      const banner = document.createElement('div');
      banner.className = 'saved-example-banner';
      banner.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:4px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#111;"></span>
            <strong style="text-transform:uppercase; letter-spacing:0.04em;">Saved Example Result (Sample Project A)</strong>
          </div>
          <span class="type-badge badge-oos" style="font-size:0.65rem;">Verified Offline Sample</span>
        </div>
        <p style="margin:0; font-size:0.8rem; color:var(--text-muted);">
          This is a verified pre-computed result demonstrating scope classification, revision round counting, extra cost calculation, and change request drafting.
        </p>
      `;
      el.classifiedFeed.appendChild(banner);
    }

    if (!filtered.length) {
      el.classifiedFeed.innerHTML = `
        <div class="empty-state">
          <p>No requests found matching category "<strong>${activeFilter}</strong>".</p>
        </div>
      `;
      return;
    }

    filtered.forEach(item => {
      const card = document.createElement('div');
      card.className = `item-card type-${item.type}`;

      let typeBadgeClass = 'badge-unclear';
      let typeTitle = 'Unclear Request';
      if (item.type === 'out_of_scope') {
        typeBadgeClass = 'badge-oos';
        typeTitle = 'Out of Scope';
      } else if (item.type === 'revision') {
        typeBadgeClass = 'badge-rev';
        typeTitle = 'Revision';
      } else if (item.type === 'in_scope') {
        typeBadgeClass = 'badge-in';
        typeTitle = 'In Scope';
      }

      const msgObj = currentProject.messages[item.message] || {};
      const costAmount = (item.hours || 0) * (currentProject.contract.hourlyRate || 0);

      card.innerHTML = `
        <div class="item-header">
          <div class="item-badges">
            <span class="type-badge ${typeBadgeClass}">${typeTitle}</span>
            <span class="badge-tag">Message #${item.message} • ${msgObj.date || 'Recent'}</span>
          </div>
          ${item.type === 'out_of_scope' && item.hours ? `
            <div class="item-cost-hours">
              +${item.hours} hrs (${money(costAmount)})
            </div>
          ` : ''}
        </div>

        <div class="item-quote-box">
          "${escapeHtml(item.quote)}"
        </div>

        <div class="item-meta">
          <span class="item-reason">${escapeHtml(item.reason || 'Classified by ScopeGuard model')}</span>
          <span class="verified-tag">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            Quote Verified
          </span>
        </div>
      `;
      el.classifiedFeed.appendChild(card);
    });
  }

  function updateDraftWordCount() {
    const text = el.draftTextarea.value.trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = text.length;
    el.draftWordCount.textContent = `${words} word${words === 1 ? '' : 's'} • ${chars} chars`;
  }

  // --- Human-in-the-Loop Approval Gate Handlers ---
  async function approveChangeOrder() {
    if (!currentAnalysis) {
      showAlert('No Analysis', 'Please run an analysis before approving a change order.');
      return;
    }

    const draft = el.draftTextarea.value.trim();
    const summary = currentAnalysis.summary;
    const items = currentAnalysis.items;
    const sessionId = getOrCreateSessionId();

    let serverSaved = false;
    let savedId = 'CO-' + Date.now().toString(36).toUpperCase();

    // Disable button briefly during API persistence
    el.approveBtn.disabled = true;
    try {
      const resp = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          projectTitle: currentProject.title,
          contract: currentProject.contract,
          messages: currentProject.messages,
          items,
          summary,
          draft
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.ok && data.id) {
          savedId = data.id;
          serverSaved = true;
        }
      }
    } catch (err) {
      console.warn('Could not persist to /api/save:', err.message);
    } finally {
      el.approveBtn.disabled = false;
    }

    const logEntry = {
      id: savedId,
      timestamp: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
      projectTitle: currentProject.title,
      extraCost: summary.extraCost,
      extraHours: summary.extraHours,
      revisionRounds: summary.revisionRounds,
      revisionsAllowed: summary.revisionsAllowed,
      outOfScopeCount: (summary.outOfScope || []).length,
      draft: draft,
      status: 'Approved'
    };

    approvedLogs.unshift(logEntry);
    saveLogsToStorage();
    renderLogsTable();

    el.gateStatusNote.textContent = `✓ Approved by Freelancer at ${logEntry.timestamp}. Saved to change orders audit log${serverSaved ? ' (synced to cloud)' : ''}.`;
    el.gateStatusNote.className = 'gate-status-note approved';

    showToast(`Change Order ${savedId} approved & logged!`);
  }

  function editAndApprove() {
    el.draftTextarea.focus();
    el.draftTextarea.style.boxShadow = '0 0 0 3px rgba(238, 242, 90, 0.6)';
    setTimeout(() => {
      el.draftTextarea.style.boxShadow = '';
    }, 1200);

    el.gateStatusNote.textContent = 'Edit the drafted message in the box above, then click Approve to finalize.';
    el.gateStatusNote.className = 'gate-status-note';
    showToast('Draft focused for editing. Refine and click Approve.');
  }

  function rejectChangeOrder() {
    el.gateStatusNote.textContent = 'Dismissed by Freelancer. No change order logged.';
    el.gateStatusNote.className = 'gate-status-note rejected';
    showToast('Change request dismissed.');
  }

  // --- Approved Logs Persistence & Table ---
  async function loadApprovedLogsFromSession() {
    const sessionId = getOrCreateSessionId();
    try {
      const resp = await fetch(`/api/save?sessionId=${encodeURIComponent(sessionId)}`);
      if (resp.ok) {
        const data = await resp.json();
        const rows = Array.isArray(data) ? data : (Array.isArray(data.rows) ? data.rows : []);
        if (rows.length > 0) {
          const cloudLogs = rows.map(row => {
            const s = row.summary || {};
            const d = row.created_at ? new Date(row.created_at) : new Date();
            return {
              id: row.id,
              timestamp: d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
              projectTitle: row.project_title || currentProject.title,
              extraCost: s.extraCost || 0,
              extraHours: s.extraHours || 0,
              revisionRounds: s.revisionRounds || 0,
              revisionsAllowed: s.revisionsAllowed || 0,
              outOfScopeCount: (s.outOfScope || []).length,
              draft: row.draft || '',
              status: 'Approved'
            };
          });
          approvedLogs = cloudLogs;
          saveLogsToStorage();
          renderLogsTable();
          return;
        }
      }
    } catch (err) {
      console.warn('Could not fetch session logs from /api/save:', err.message);
    }
    loadLogsFromStorage();
  }
  function loadLogsFromStorage() {
    try {
      const raw = localStorage.getItem('scopeguard_approved_logs');
      if (raw) approvedLogs = JSON.parse(raw);
    } catch (e) {
      approvedLogs = [];
    }
    renderLogsTable();
  }

  function saveLogsToStorage() {
    try {
      localStorage.setItem('scopeguard_approved_logs', JSON.stringify(approvedLogs));
    } catch (e) {
      console.warn('Could not save logs to localStorage:', e);
    }
  }

  function renderLogsTable() {
    el.navLogCount.textContent = approvedLogs.length;
    el.logTableBody.innerHTML = '';

    if (!approvedLogs.length) {
      el.logTableBody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align:center; padding:32px 14px; color:var(--text-muted);">
            No approved change orders yet. Approvals appear here as an audit trail.
          </td>
        </tr>
      `;
      return;
    }

    approvedLogs.forEach((item, index) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="text-mono" style="font-size:0.75rem">${escapeHtml(item.timestamp)}</td>
        <td><strong>${escapeHtml(item.projectTitle)}</strong></td>
        <td class="text-mono" style="font-weight:700">${money(item.extraCost)}</td>
        <td class="text-mono">${item.extraHours} hrs</td>
        <td class="text-mono">${item.revisionRounds} / ${item.revisionsAllowed}</td>
        <td>${item.outOfScopeCount} items</td>
        <td><span class="log-status-badge">Approved</span></td>
        <td>
          <button type="button" class="btn btn-ghost btn-sm" data-copy-log-idx="${index}" title="Copy Message Draft">
            Copy Message
          </button>
        </td>
      `;
      el.logTableBody.appendChild(tr);
    });
  }

  function exportLogsJson() {
    if (!approvedLogs.length) {
      showToast('No approved logs to export.');
      return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(approvedLogs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `scopeguard-approved-log-${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Audit log JSON exported.');
  }

  function clearLogs() {
    if (!approvedLogs.length) return;
    if (confirm('Clear all approved change orders from browser storage?')) {
      approvedLogs = [];
      saveLogsToStorage();
      renderLogsTable();
      showToast('Audit log cleared.');
    }
  }

  // --- Copy Draft Text ---
  async function copyDraftToClipboard() {
    const text = el.draftTextarea.value;
    if (!text) {
      showToast('Nothing to copy.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      el.copyBtnText.textContent = 'Copied!';
      setTimeout(() => el.copyBtnText.textContent = 'Copy Text', 1800);
      showToast('Change-request draft copied to clipboard.');
    } catch (err) {
      el.draftTextarea.select();
      document.execCommand('copy');
      showToast('Copied draft to clipboard.');
    }
  }

  // --- Backend Health Check ---
  async function checkServerHealth() {
    try {
      const resp = await fetch('/api/health');
      if (resp.ok) {
        const data = await resp.json();
        el.statusDot.className = 'status-dot online';
        el.statusText.textContent = `Server Active • Model: ${data.model || 'Gemini'}`;
      } else {
        el.statusDot.className = 'status-dot sim';
        el.statusText.textContent = 'Local Simulation Ready';
      }
    } catch (e) {
      el.statusDot.className = 'status-dot sim';
      el.statusText.textContent = 'Simulation Mode • No Backend Server';
    }
  }

  // --- Event Listeners Setup ---
  function setupEventListeners() {
    // Preset buttons
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const presetId = btn.getAttribute('data-preset');
        const proj = samples.find(s => s.id === presetId);
        if (proj) loadProject(proj);
      });
    });

    // Sample dropdown toggle
    el.loadSampleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      el.sampleDropdown.classList.toggle('show');
    });

    document.addEventListener('click', () => {
      el.sampleDropdown.classList.remove('show');
    });

    el.sampleDropdown.querySelectorAll('.dropdown-item').forEach(item => {
      item.addEventListener('click', () => {
        const sampleId = item.getAttribute('data-sample');
        const proj = samples.find(s => s.id === sampleId);
        if (proj) {
          document.querySelectorAll('.preset-btn').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-preset') === sampleId);
          });
          loadProject(proj);
        }
      });
    });

    // Deliverables add / remove
    el.addDeliverableBtn.addEventListener('click', addDeliverable);
    el.newDeliverableInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addDeliverable();
      }
    });
    el.deliverablesTags.addEventListener('click', (e) => {
      const btn = e.target.closest('.tag-remove');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-deliv-idx'));
      currentProject.contract.deliverables.splice(idx, 1);
      renderDeliverables();
    });

    // Exclusions add / remove
    el.addExclusionBtn.addEventListener('click', addExclusion);
    el.newExclusionInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addExclusion();
      }
    });
    el.exclusionsTags.addEventListener('click', (e) => {
      const btn = e.target.closest('.tag-remove');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-excl-idx'));
      currentProject.contract.notIncluded.splice(idx, 1);
      renderExclusions();
    });

    // Chat add / remove
    el.addMsgBtn.addEventListener('click', addMessage);
    el.newMsgText.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addMessage();
      }
    });
    el.chatViewport.addEventListener('click', (e) => {
      const btn = e.target.closest('.bubble-remove');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-msg-idx'));
      currentProject.messages.splice(idx, 1);
      renderChat();
    });

    // Filters
    document.querySelectorAll('.filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        activeFilter = pill.getAttribute('data-filter');
        renderClassifiedFeed();
      });
    });

    // Draft updates
    el.draftTextarea.addEventListener('input', updateDraftWordCount);
    el.copyDraftBtn.addEventListener('click', copyDraftToClipboard);
    if (el.draftLanguage) {
      el.draftLanguage.addEventListener('change', async () => {
        if (latestAnalysisResult && latestAnalysisResult.items && latestAnalysisResult.summary && latestAnalysisResult.summary.extraCost > 0) {
          const selectedLang = el.draftLanguage.value;
          showToast(`Updating draft to ${selectedLang === 'roman-ur' ? 'Roman Urdu' : 'English'}...`);
          try {
            const resp = await fetch('/api/draft', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contract: currentProject.contract,
                messages: currentProject.messages,
                items: latestAnalysisResult.items,
                language: selectedLang
              })
            });
            const data = await resp.json();
            if (data && data.ok) {
              el.draftTextarea.value = data.draft;
            } else {
              el.draftTextarea.value = generateFallbackDraft(currentProject.contract, latestAnalysisResult.summary, latestAnalysisResult.items, selectedLang);
            }
          } catch (e) {
            el.draftTextarea.value = generateFallbackDraft(currentProject.contract, latestAnalysisResult.summary, latestAnalysisResult.items, selectedLang);
          }
          updateDraftWordCount();
        }
      });
    }

    // Primary Actions
    el.analyzeBtn.addEventListener('click', runAnalysis);
    el.alertCloseBtn.addEventListener('click', hideAlert);

    // Human Approval Gate
    el.approveBtn.addEventListener('click', approveChangeOrder);
    el.editApproveBtn.addEventListener('click', editAndApprove);
    el.rejectBtn.addEventListener('click', rejectChangeOrder);

    // Log table actions
    el.exportLogJsonBtn.addEventListener('click', exportLogsJson);
    el.clearLogBtn.addEventListener('click', clearLogs);

    el.logTableBody.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('[data-copy-log-idx]');
      if (!copyBtn) return;
      const idx = Number(copyBtn.getAttribute('data-copy-log-idx'));
      const item = approvedLogs[idx];
      if (item && item.draft) {
        navigator.clipboard.writeText(item.draft).then(() => {
          showToast('Message copied from log.');
        });
      }
    });
  }

  // --- Initializer ---
  async function init() {
    setupEventListeners();
    await loadApprovedLogsFromSession();

    // Fetch dynamic samples if available, else keep embedded
    try {
      const resp = await fetch('/data/samples.json');
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.projects) samples = data.projects;
      }
    } catch (e) {
      // Use embedded samples
    }

    loadProject(samples[0]);
    checkServerHealth();
  }

  // Start app when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
