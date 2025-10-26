

/* ======= Lagring ======= */
const STORE_SAMPLES = 'data/samples.json'; // Versjon oppdatert
const STORE_USER = 'data/user.json';
const STORE_STRUCT = 'data/avdelinger.json';
const STORE_FDV = 'data/fdv.json';
const STORE_SETTINGS = 'data/settings.json';
const STORE_FEEDBACKS = 'data/feedback.json';
function loadJSON(key, fallback = []) {
  try {
    const s = localStorage.getItem(key);
    if (s) return JSON.parse(s);
  } catch (e) {
    console.warn('Feil ved lasting av', key, e);
  }
  return fallback;
}
function saveJSON(key, val){ localStorage.setItem(key, JSON.stringify(val)); }
/* ======= Konstanter & tilstand ======= */
const ALL_SIEVES = [250,180,125,90,80,63,56,50,45,40,31.5,22.4,16,11.2,8,5.6,4,2,1,0.5,0.250,0.125,0.063];
const PAN = 'PAN';
const FLIS_LEFT = [63,50,40,31.5,25,20,16,12.5,10,8,6.3,5,4,3.15,2.5,2,1.6,1.25,1,0.8];
const FLIS_RIGHT = [40,31.5,25,20,16,12.5,10,8,6.3,5,4,3.15,2.5,2,1.6,1.25,1,0.8,0.63,0.5];
const LA_LABELS = ['10-12.5', '12.5-14', '1.6'];
const MD_LABELS = ['10-12.5', '12.5-14', '1.6']; // Lik LA
const KM_LABELS = ['11.2-14', '14-16', '2', 'Densitet'];

let currentFilters = {dept: '', varestatus: '', frac: '', from: null, to: null, provetaker: '', status: 'underbehandling'};
let samples = loadJSON(STORE_SAMPLES);
let selectedSampleId = null;
let currentUser = loadJSON(STORE_USER);
let STRUCT = loadJSON(STORE_STRUCT);
let FDV = loadJSON(STORE_FDV);
let SETTINGS = loadJSON(STORE_SETTINGS);
let feedbacks = loadJSON(STORE_FEEDBACKS, []);
function saveFeedbacks() { saveJSON(STORE_FEEDBACKS, feedbacks); }
function saveSamples(){ saveJSON(STORE_SAMPLES, samples); }
function saveUser(){ saveJSON(STORE_USER, currentUser); }
function saveSettings(){ saveJSON(STORE_SETTINGS, SETTINGS); }
/* ======= Serial / veiing (samme stabile logikk som før) ======= */
let port, reader, keepReading = true;
let registerMode = 'auto'; // 'auto'|'manual'|'keyboard'
let weighingMode = 'none'; // 'tara'|'wet'|'dry'|'sieving'|'flis'|'la'|'md'|'km'|'none'
let currentSieveIndex = -1;
const STAB_MS = 5000, TOL_G = 0.1;
let stableStartWeight = null, stableStartTime = null;
let waitingForChange = false, lastCaptured = null;
let lastInstant = null;
let flisSel = null; // {side:'left'|'right', idx:number}
let analysisSel = null; // for LA, MD, KM {type: 'la'|'md'|'km', idx: number}
/* ======= UI refs ======= */
const ui = {
    // Views
    welcomeView: document.getElementById('welcomeView'), newSampleView: document.getElementById('newSampleView'), weighingView: document.getElementById('weighingView'),
    // Lists
   
    sampleList: document.getElementById('sampleList'),
    //buttons
    withoutMinMax: document.getElementById("minMax"),
    // User
    userSelect: document.getElementById('userSelect'),
    // Sort
    toggleSortPanel: document.getElementById('toggleSortPanel'), sortPanel: document.getElementById('sortPanel'),
    sortDept: document.getElementById('sortDept'), sortStatus: document.getElementById('sortStatus'), sortFrac: document.getElementById('sortFrac'),
    sortFrom: document.getElementById('sortFrom'), sortTo: document.getElementById('sortTo'),
    applySortBtn: document.getElementById('applySortBtn'), compareBtn: document.getElementById('compareBtn'),
    selectAllBtn: document.getElementById('selectAllBtn'),
    //export
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    // New sample form
    newSampleBtn: document.getElementById('newSampleBtn'), cancelSampleBtn: document.getElementById('cancelSampleBtn'), newSampleForm: document.getElementById('newSampleForm'),
    departmentSelect: document.getElementById('departmentSelect'), fractionSelect: document.getElementById('fractionSelect'), varestatus: document.getElementById('varestatus'),
    fractionHint: document.getElementById('fractionHint'), dateTaken: document.getElementById('dateTaken'),
    externalCustomer: document.getElementById('externalCustomer'), fractionInput: document.getElementById('fractionInput'),
    commentInput: document.getElementById('commentInput'),
    // Header dropdown
    headerMenuBtn: document.getElementById('headerMenuBtn'), headerDropdown: document.getElementById('headerDropdown'), editSampleBtn: document.getElementById('editSampleBtn'),
    deleteSampleBtn: document.getElementById('deleteSampleBtn'), clearLogBtn: document.getElementById('clearLogBtn'),
    // Connection
    connectButton: document.getElementById('connectButton'), disconnectButton: document.getElementById('disconnectButton'), status: document.getElementById('status'),
    // Titles
    weighingHeader: document.getElementById('weighingHeader'), weighingSubHeader: document.getElementById('weighingSubHeader'),

    // Prelim
    taraWeight: document.getElementById('taraWeight'), wetWeight: document.getElementById('wetWeight'), dryWeight: document.getElementById('dryWeight'),
    preliminaryInstruction: document.getElementById('preliminaryInstruction'),
    // Tabs
    tabGrad: document.getElementById('tabGrad'), tabFlis: document.getElementById('tabFlis'), gradSection: document.getElementById('gradSection'),erVasket: document.getElementById("erVasket"), flisSection: document.getElementById('flisSection'),
    tabLA: document.getElementById('tabLA'), tabMD: document.getElementById('tabMD'), tabKM: document.getElementById('tabKM'),
    laSection: document.getElementById('laSection'), mdSection: document.getElementById('mdSection'), kmSection: document.getElementById('kmSection'),
    tabfukt: document.getElementById("tabFukt"), fuktSection: document.getElementById("fuktSection"),
    moreAnalysesBtn: document.getElementById('moreAnalysesBtn'), moreAnalysesMenu: document.getElementById('moreAnalysesMenu'),
    // Sieve
    sieveList: document.getElementById('sieveList'), addSieveInput: document.getElementById('addSieveInput'), addSieveBtn: document.getElementById('addSieveBtn'),
    startSieveBtn: document.getElementById('startSieveBtn'),
    // Save
    saveTxtBtn: document.getElementById('saveTxtBtn'), savePdfBtn: document.getElementById('savePdfBtn'),
    // Mode
    modeAuto: document.getElementById('modeAuto'), modeManual: document.getElementById('modeManual'), modeKeyb: document.getElementById('modeKeyb'),
    manualCaptureBtn: document.getElementById('manualCaptureBtn'),
    keyboardCaptureInput: document.getElementById('keyboardCaptureInput'), keyboardCaptureBtn: document.getElementById('keyboardCaptureBtn'),
    // Flis lists & result
    flisLeftList: document.getElementById('flisLeftList'), flisRightList: document.getElementById('flisRightList'), flisResult: document.getElementById('flisResult'), flisOk: document.getElementById('flisOk'),
    // LA, MD, KM lists & results
    laList: document.getElementById('laList'), laResult: document.getElementById('laResult'), laOk: document.getElementById('laOk'),
    mdList: document.getElementById('mdList'), mdResult: document.getElementById('mdResult'), mdOk: document.getElementById('mdOk'),
    kmList: document.getElementById('kmList'), kmResult: document.getElementById('kmResult'), kmOk: document.getElementById('kmOk'),
    fuktList: document.getElementById("fuktList"), fuktResult: document.getElementById("fuktResult"),
    proveInfoSection: document.getElementById('proveInfoSection'),
    tabProveInfo: document.getElementById('tabProveInfo'),
    editProveInfoBtn: document.getElementById('editProveInfoBtn'),
    folgenummer: document.getElementById('folgenummer'),
    infoFolgenummer: document.getElementById('infoFolgenummer'),
    infoLabsysNr: document.getElementById('infoLabsysNr'),
    infoDateTaken: document.getElementById('infoDateTaken'),
    infoDepartment: document.getElementById('infoDepartment'),
    infoVarestatus: document.getElementById('infoVarestatus'),
    infoFraction: document.getElementById('infoFraction'),
    infoProvetaker: document.getElementById('infoProvetaker'),
    infoComment: document.getElementById('infoComment'),
    uploadPdf: document.getElementById('uploadPdf'),
    pdfComment: document.getElementById('pdfComment'),
    sendPdfBtn: document.getElementById('sendPdfBtn'),
    ferdigCheck: document.getElementById('ferdigCheck'),
    // Admin Provetakere
    provetakerName: document.getElementById('provetakerName'),
    addProvetakerBtn: document.getElementById('addProvetakerBtn'),
    provetakerList: document.getElementById('provetakerList'),
    // Sort updates
    sortProvetaker: document.getElementById('sortProvetaker'),
    sortSampleStatus: document.getElementById('sortSampleStatus'),
    // New Sample updates
    provetakerSelect: document.getElementById('provetakerSelect'),
   
   
    // Admin
    adminOpenBtn: document.getElementById('adminOpenBtn'), adminBackdrop: document.getElementById('adminBackdrop'), adminCloseBtn: document.getElementById('adminCloseBtn'),
    adminStatus: document.getElementById('adminStatus'), adminLogin: document.getElementById('adminLogin'), adminUnlockBtn: document.getElementById('adminUnlockBtn'),
    adminPass: document.getElementById('adminPass'), adminErr: document.getElementById('adminErr'), adminApp: document.getElementById('adminApp'), adminTabs: document.querySelectorAll('.admintab'),
    // Admin: struktur
    deptName: document.getElementById('deptName'), addDeptBtn: document.getElementById('addDeptBtn'), deptList: document.getElementById('deptList'),
    structDeptSel: document.getElementById('structDeptSel'), fracName: document.getElementById('fracName'), addFracBtn: document.getElementById('addFracBtn'), fracList: document.getElementById('fracList'),
    // Admin: FDV
    fdvDeptFilter: document.getElementById('fdvDeptFilter'), fdvList: document.getElementById('fdvList'), fdvEditorTitle: document.getElementById('fdvEditorTitle'),
    fdvEditor: document.getElementById('fdvEditor'), fdvSaveBtn: document.getElementById('fdvSaveBtn'), fdvInactiveNote: document.getElementById('fdvInactiveNote'),
    fdvGradering: document.getElementById('fdvGradering'), fdvFinstoffMin: document.getElementById('fdvFinstoffMin'), fdvFinstoffMax: document.getElementById('fdvFinstoffMax'),
    fdvFlis: document.getElementById('fdvFlis'), fdvLA: document.getElementById('fdvLA'), fdvMD: document.getElementById('fdvMD'), fdvKM: document.getElementById('fdvKM'),
    fdvAddSieveVal: document.getElementById('fdvAddSieveVal'), fdvAddSieveBtn: document.getElementById('fdvAddSieveBtn'), fdvSieveTable: document.getElementById('fdvSieveTable'),
    // Admin: Innstillinger
    logoUpload: document.getElementById('logoUpload'), logoPreviewContainer: document.getElementById('logoPreviewContainer'), logoPreview: document.getElementById('logoPreview'), logoClearBtn: document.getElementById('logoClearBtn'),
    // Compare
    compareModal: document.getElementById('compareModal'), compareClose: document.getElementById('compareClose'), compareCanvas: document.getElementById('compareCanvas'),
    compareLegend: document.getElementById('compareLegend'), compareTable: document.getElementById('compareTable'), compareInfo: document.getElementById('compareInfo'),
    saveComparePdfBtn: document.getElementById('saveComparePdfBtn'),
    withoutGraph: document.getElementById('withoutGraph')
};
const styles = {
    statusBadge: "flex items-center gap-2 text-sm font-medium py-1 px-3 rounded-full",
    statusConnected: "bg-green-100 text-green-700",
    statusDisconnected: "bg-red-100 text-red-700",
};
function todayNO(){ return new Date().toLocaleDateString('no-NO'); }
function labelForSieve(s){ return s===PAN? 'Bunnpanne' : `${s} mm`; }
function uniqueSievesDesc(arr){ const nums=[...new Set(arr.filter(x=>x!==PAN))].filter(x=>typeof x==='number').sort((a,b)=>b-a); return arr.includes(PAN)?[...nums,PAN]:nums; }
function round2(num) { return Math.round(num * 100) / 100; }
/* ======= List / render ======= */
window.addEventListener('click', (e)=>{
    if(!e.target.closest('[data-smenu]') && !e.target.closest('#headerMenuBtn') && !e.target.closest('#moreAnalysesBtn')) {
        document.querySelectorAll('.dropdown-content').forEach(el=>el.classList.remove('show'));
    }
});

function getCurrentNextFolge() {
  const next = parseInt(localStorage.getItem('nextSampleNumber') || '1', 10);
  return 'a' + next; // Vis uten å inkrementere
}
function editSampleInline(id){
    const s=samples.find(x=>x.id===id);
    if(!s) return;
    
    const nd=prompt('Endre Avdeling:', s.department||'');
    if(nd===null) return;
    s.department=nd.trim();
    if (s.department === 'Ekstern') {
        const nc = prompt('Endre Kundenavn (Ekstern):', s.customerName || '');
        if (nc === null) return;
        s.customerName = nc.trim();
    } else {
         const ni=prompt('Endre Fraksjon (d-D):', s.itemNumber||'');
        if(ni===null) return;
        s.itemNumber=ni.trim();
    }
    const ns=prompt('Endre Varestatus (Produksjonskontroll/Lager/Test/FoU):', s.varestatus||'');
    if(ns===null) return;
    s.varestatus=ns.trim();
    const nt=prompt('Endre Dato tatt ut (YYYY-MM-DD):', s.dateTaken||'');
    if(nt===null) return;
    s.dateTaken=nt.trim();
    const np=prompt('Endre Prøvetaker:', s.provetaker||'');
    if(np===null) return;
    s.provetaker=np.trim();
    const ncmt=prompt('Endre Kommentar:', s.comment||'');
    if(ncmt===null) return;
    s.comment=ncmt.trim();
    s.sieves = calculateSievesFromFDV(s.department, s.itemNumber, s.sieves);
    saveSamples();
    renderSampleList();
    if(selectedSampleId===id) selectSample(id);
}
function selectSample(id){
    selectedSampleId=id;
    const s=getActiveSample();
    if(!s) return;
    const isExternal = s.department === 'Ekstern';
    const itemNumber = isExternal ? s.customerName : s.itemNumber;
    const itemLabel = isExternal ? s.itemNumber : '';
    ui.weighingHeader.textContent=`Analyse for: ${s.folgenummer||''}`;
    ui.weighingSubHeader.textContent=`${itemNumber||''}${itemLabel ? ' • ' + itemLabel : ''} • ${s.department||''} • ${s.varestatus||''}${s.dateTaken?(' • Dato tatt ut: '+s.dateTaken):''}`;
    // Sikter fra FDV om aktiv, ellers behold
    s.sieves = calculateSievesFromFDV(s.department, s.itemNumber, s.sieves);
    renderSieveList(s);
    renderFlisLists(s);
    updateFlisResult(s);
    renderAnalysisList(s, 'la');
    updateAnalysisResult(s, 'la');
    renderAnalysisList(s, 'md');
    updateAnalysisResult(s, 'md');
    renderAnalysisList(s, 'km');
    updateAnalysisResult(s, 'km');
    updatePreliminaryWeights(s);
    const erVasketCheck = document.getElementById('erVasket');
    erVasketCheck.checked = s.erVasket || false;
    erVasketCheck.addEventListener('change', () => {
        s.erVasket = erVasketCheck.checked;
        saveSamples();
    // Oppdater visning hvis nødvendig, f.eks. renderSieveList(s); updatePreliminaryWeights(s);
    });
    // Tabs
    const hasFlisTab = s.analyses.includes('FLIS');
    const hasLATab = s.analyses.includes('LA');
    const hasMDTab = s.analyses.includes('MD');
    const hasKMTab = s.analyses.includes('KM');
    const hasFuktTab = s.analyses.includes("Fukt")
    ui.tabFlis.classList.toggle('hidden', !hasFlisTab);
    ui.tabLA.classList.toggle('hidden', !hasLATab);
    ui.tabMD.classList.toggle('hidden', !hasMDTab);
    ui.tabKM.classList.toggle('hidden', !hasKMTab);
    ui.tabfukt.classList.toggle('hidden', !hasFuktTab);
    if (weighingMode === 'none') {
        ui.tabGrad.classList.add('tab-btn-active');
        ui.gradSection.classList.remove('hidden');
        [ui.flisSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
        [ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM,ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    }
    // Default to proveInfoTab
    ui.tabProveInfo.classList.add('tab-btn-active');
    [ui.tabGrad, ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM, ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    ui.proveInfoSection.classList.remove('hidden');
    [ui.gradSection, ui.flisSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
    renderProveInfo(s);
    ui.saveTxtBtn.disabled=false;
    ui.savePdfBtn.disabled=false;
    showView(ui.weighingView);
    saveSamples();
    updateMoreAnalysesMenuItems(); // Oppdater meny etter valg av prøve
    renderSampleList();

    // Oppdatering for flis: Sjekk om flis trengs for denne måneden
    if (isFirstOfMonthForFlis(s.department, s.itemNumber)) {
        if (!s.analyses.includes('FLIS')) {
            s.analyses.push('FLIS');  // Legg til FLIS hvis ikke allerede
            saveSamples();  // Lagre endring
        }
        if (!s.flis.ok) {
            // Gjør flis-tab rød
            const flisTab = document.getElementById('tabFlis');  // Tilpass ID hvis annet
            if (flisTab) {
                flisTab.classList.add('needs-flis');  // CSS: .needs-flis { background-color: red; color: white; }
            }
            // Auto-åpne flis-tab
            switchToTab('flis');  // Kall din tab-switching funksjon, tilpass hvis nødvendig
        }
    } else {
        // Fjern rød hvis ikke nødvendig
        const flisTab = document.getElementById('tabFlis');
        if (flisTab) flisTab.classList.remove('needs-flis');
    }
}
/* ======= Views ======= */
function showView(v){
    ui.welcomeView.classList.add('hidden');
    ui.newSampleView.classList.add('hidden');
    ui.weighingView.classList.add('hidden');
    v.classList.remove('hidden');
}

ui.sendPdfBtn.addEventListener('click', () => {
  const s = getActiveSample();
  if (!s) return alert('Velg en prøve først.');
  const file = ui.uploadPdf.files[0];
  const comment = ui.pdfComment.value.trim();
  if (!file) return alert('Velg en PDF-fil.');
  if (file.type !== 'application/pdf') return alert('Kun PDF-filer støttes.');
  const reader = new FileReader();
  reader.onload = (e) => {
    feedbacks.push({
        id: Date.now(),                 // unik id
        sampleId: s.id,
        folgenummer: s.folgenummer,
        department: s.department,
        varestatus: s.varestatus,
        fraction: s.itemNumber,
        dateTaken: s.dateTaken,         // YYYY-MM-DD
        pdfData: e.target.result,
        comment: comment || 'Ingen kommentar',
        date: new Date().toLocaleString('no-NO'),
        closed: false,                  // aktiv (ikke lukket)
        closureNote: null,              // tiltak ved lukking
        closureDate: null
    });
    saveFeedbacks();
    saveFeedbacks();
    alert('PDF sendt');
    ui.uploadPdf.value = '';
    ui.pdfComment.value = '';
  };
  reader.readAsDataURL(file);  // Base64 for local save/download
});
/* ======= Opprett prøve ======= */
function refreshDeptSelects(){
    // New sample
    ui.departmentSelect.innerHTML='';
    STRUCT.departments.forEach(d=>{
        const o=document.createElement('option');
        o.value=d;
        o.textContent=d;
        ui.departmentSelect.appendChild(o);
    });
    onDepartmentChangedForNew();
    // Sort panel
    ui.sortDept.innerHTML='<option value="">(alle)</option>';
    STRUCT.departments.forEach(d=>{
        const o=document.createElement('option');
        o.value=d;
        o.textContent=d;
        ui.sortDept.appendChild(o);
    });
    // Fraksjon filter
    refreshSortFractionOptions();
}
function onDepartmentChangedForNew(){
    const d = ui.departmentSelect.value;
    const isExternal = d === 'Ekstern';
    ui.externalCustomer.classList.toggle('hidden', !isExternal);
    ui.fractionSelect.classList.toggle('hidden', isExternal);
    ui.fractionInput.classList.toggle('hidden', !isExternal);
    if (isExternal) {
        ui.fractionHint.classList.add('hidden');
        return;
    }
    const list = STRUCT.fractions[d] || [];
    ui.fractionSelect.innerHTML='';
    let count=0;
    list.forEach(fr=>{
        const isActive = !!(FDV[d] && FDV[d][fr] && FDV[d][fr].active);
        const o=document.createElement('option');
        o.value=fr;
        o.textContent=isActive? fr : `${fr} (inaktiv FDV)`;
        ui.fractionSelect.appendChild(o);
        count++;
    });
    ui.fractionSelect.disabled = count===0;
    ui.fractionHint.classList.toggle('hidden', count>0);
}
ui.departmentSelect.addEventListener('change', onDepartmentChangedForNew);
ui.newSampleBtn.addEventListener('click',()=>{
    ui.newSampleForm.reset();
    showView(ui.newSampleView);
});
ui.cancelSampleBtn.addEventListener('click',()=>showView(ui.welcomeView));
ui.newSampleForm.addEventListener('submit',(e)=>{
    e.preventDefault();

    const folge = getNextSampleNumber();  
 
    const labsysNr = document.getElementById('labsysNr').value.trim();
    const dateTaken = ui.dateTaken.value || '';
    const department = ui.departmentSelect.value;
    const varestatus = ui.varestatus.value;
    let fraction, customerName = '';
    const comment = ui.commentInput.value.trim();
    const provetaker = ui.provetakerSelect.value;
    if (department === 'Ekstern') {
        customerName = ui.externalCustomer.value.trim();
        fraction = ui.externalCustomer.value.trim();  // Assuming typo in original; use correct ID if different
        if (!fraction) { alert('Fraksjon må fylles ut for Ekstern.'); return; }
    } else {
        fraction = ui.fractionSelect.value;
    }
    const newSample = {
        id:'sample_'+Date.now(), folgenummer: folge,  // Use auto-generated folge here
        labsysNr, department, itemNumber:fraction, varestatus, date:new Date().toLocaleString('no-NO'), dateTaken,
        customerName, // Kun for 'Ekstern'
        comment,
        provetaker,
        taraWeight:null, wetWeight:null, dryWeight:null,
        sieves:[], sieveLog:[],
        flis:{ left:FLIS_LEFT.map(()=>null), right:FLIS_RIGHT.map(()=>null), ok:false },
        la:{ values: [null, null, null], ok:false, result: NaN },
        md:{ values: [null, null, null], ok:false, result: NaN },
        km:{ values: [null, null, null, null], ok:false, result: NaN },
        analyses: ['GRAD'],  // Combined duplicate arrays into one
        erVasket: false,
        ferdig: false
         // alltid korngradering
    };
    // Bestem om Flis skal auto-vises
    if(isFirstOfMonthForFlis(department, fraction)){
        newSample.analyses.push('FLIS');
    }
    // Siktsett basert på FDV hvis aktiv; ellers fallback “smart”
    newSample.sieves = calculateSievesFromFDV(department, fraction, []);
    samples.push(newSample);
    saveSamples();
    renderSampleList();
    selectSample(newSample.id);
    // Update input for next (static, no extra increment)
    document.getElementById('folgenummer').value = getCurrentNextFolge();
});
/* ======= FDV & siktsett ======= */
function calculateSievesFromFDV(dept, frac, current = []) {
    const fdv = FDV[dept]?.[frac];
    let baseSieves = [...current.filter(x => x !== PAN)]; // Start med dine manuelle sikter (uten PAN)
   
    // Merge FDV kun hvis baseSieves er tom (dvs. første gang, eller ingen sikter enda)
    if (baseSieves.length === 0 && fdv && fdv.active && Array.isArray(fdv.sieveReq) && fdv.sieveReq.length) {
        const fdvNums = fdv.sieveReq.map(r => r.sieve).filter(v => typeof v === 'number');
        baseSieves = [...new Set([...baseSieves, ...fdvNums])]; // Merge (men siden tom, blir kun FDV)
    } else if (baseSieves.length === 0) {
        // Fallback "smart" hvis tom og ingen FDV
        const parts = frac?.replace(',', '.').split(/[-/]/).map(p => p.trim()) || [];
        if (parts.length === 2) {
            const d = parseFloat(parts[0]), D = parseFloat(parts[1]);
            if (!isNaN(d) && !isNaN(D)) {
                if (d === 0) { // finstoff opp til D
                    const asc = [...ALL_SIEVES].reverse();
                    const upTo = asc.filter(s => s <= D);
                    const above = asc.find(s => s > D);
                    baseSieves = [...new Set(above ? [...upTo, above] : upTo)];
                } else { // vanlig fraksjon
                    const base = [closestSieve(2 * D), closestSieve(1.4 * D), closestSieve(D), closestSieve(d), closestSieve(d / 2), 0.063];
                    baseSieves = [...new Set(base)];
                }
            }
        }
        if (baseSieves.length === 0) {
            baseSieves = [...ALL_SIEVES];
        }
    }
   
    // Sort descending og legg til PAN hvis ikke der
    baseSieves.sort((a, b) => b - a);
    return uniqueSievesDesc([...baseSieves, PAN]);
}
function closestSieve(t){
    if (t < 0.063) return 0.063;
    return ALL_SIEVES.reduce((p,c)=>Math.abs(c-t)<Math.abs(p-t)?c:p);
}
/* ======= Velg prøve ======= */
/* ======= Velg prøve ======= */
function selectSample(id){
selectedSampleId=id;
const s=getActiveSample();
if(!s) return;
const isExternal = s.department === 'Ekstern';
const itemNumber = isExternal ? s.customerName : s.itemNumber;
const itemLabel = isExternal ? s.itemNumber : '';
ui.weighingHeader.textContent=`Analyse for: ${s.folgenummer||''}`;
ui.weighingSubHeader.textContent=`${itemNumber||''}${itemLabel ? ' • ' + itemLabel : ''} • ${s.department||''} • ${s.varestatus||''}${s.dateTaken?(' • Dato tatt ut: '+s.dateTaken):''}`;
// Sikter fra FDV om aktiv, ellers behold
s.sieves = calculateSievesFromFDV(s.department, s.itemNumber, s.sieves);
// Initialiser flis hvis nødvendig
if (s.analyses.includes('FLIS') && !s.flis) {
s.flis = { left: FLIS_LEFT.map(()=>null), right: FLIS_RIGHT.map(()=>null), ok: false };
saveSamples();
}
renderSieveList(s);
renderFlisLists(s);
updateFlisResult(s);
renderAnalysisList(s, 'la');
updateAnalysisResult(s, 'la');
renderAnalysisList(s, 'md');
updateAnalysisResult(s, 'md');
renderAnalysisList(s, 'km');
updateAnalysisResult(s, 'km');
updatePreliminaryWeights(s);
const erVasketCheck = document.getElementById('erVasket');
erVasketCheck.checked = s.erVasket || false;
erVasketCheck.addEventListener('change', () => {
s.erVasket = erVasketCheck.checked;
saveSamples();
// Oppdater visning hvis nødvendig, f.eks. renderSieveList(s); updatePreliminaryWeights(s);
});
// Tabs
const hasFlisTab = s.analyses.includes('FLIS');
const hasLATab = s.analyses.includes('LA');
const hasMDTab = s.analyses.includes('MD');
const hasKMTab = s.analyses.includes('KM');
const hasFuktTab = s.analyses.includes("Fukt")
ui.tabFlis.classList.toggle('hidden', !hasFlisTab);
ui.tabLA.classList.toggle('hidden', !hasLATab);
ui.tabMD.classList.toggle('hidden', !hasMDTab);
ui.tabKM.classList.toggle('hidden', !hasKMTab);
ui.tabfukt.classList.toggle('hidden', !hasFuktTab);
if (weighingMode === 'none') {
ui.tabGrad.classList.add('tab-btn-active');
ui.gradSection.classList.remove('hidden');
[ui.flisSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
[ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM,ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
}
// Default to proveInfoTab
ui.tabProveInfo.classList.add('tab-btn-active');
[ui.tabGrad, ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM, ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
ui.proveInfoSection.classList.remove('hidden');
[ui.gradSection, ui.flisSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
renderProveInfo(s);
ui.saveTxtBtn.disabled=false;
ui.savePdfBtn.disabled=false;
showView(ui.weighingView);
saveSamples();
updateMoreAnalysesMenuItems(); // Oppdater meny etter valg av prøve
renderSampleList();
renderProveInfo(s)
// Oppdatering for flis: Sjekk om flis trengs for denne måneden
if (s.analyses.includes('FLIS')) {  // Endret: Kun hvis allerede har FLIS
if (!s.flis.ok) {
// Gjør flis-tab rød
const flisTab = document.getElementById('tabFlis');
if (flisTab) {
flisTab.classList.add('needs-flis'); // CSS: .needs-flis { background-color: red; color: white; }
}
} else {
// Fjern rød hvis ok
const flisTab = document.getElementById('tabFlis');
if (flisTab) flisTab.classList.remove('needs-flis');
}
} else {
// Fjern rød hvis ikke FLIS i det hele tatt
const flisTab = document.getElementById('tabFlis');
if (flisTab) flisTab.classList.remove('needs-flis');
}
}
function renderProveInfo(s) {
  if (!s) return;
  ui.infoFolgenummer.textContent = s.folgenummer || '-';
  ui.infoLabsysNr.textContent = s.labsysNr || '-';
  ui.infoDateTaken.textContent = s.dateTaken || '-';
  ui.infoDepartment.textContent = s.department || '-';
  ui.infoVarestatus.textContent = s.varestatus || '-';
  ui.infoFraction.textContent = (s.department === 'Ekstern' ? s.customerName : s.itemNumber) || '-';
  ui.infoProvetaker.textContent = s.provetaker || '-';
  ui.infoComment.textContent = s.comment || '-';
}



function calculateAnalysisResult(s, type) {
  const vals = s[type]?.values || [];
  if (vals.some((v, i) => i < 3 && v == null)) return NaN; // Krever minst de tre første verdiene
  
  const numerator = vals[0] + vals[1] - vals[2]; // Tap: (input1 + input2 - input3)
  const denominator = vals[0] + vals[1]; // Initial masse: (input1 + input2)
  
  if (denominator <= 0 || isNaN(numerator) || isNaN(denominator)) return NaN; // Unngå divisjon med null/negativ eller ugyldige tall
  
  const percent = (numerator / denominator) * 100;
  
  // For KM: Lagre densitet separat hvis tilgjengelig (vals[3])
  if (type === 'km' && vals[3] != null) {
    s[type].density = vals[3]; // Lagre for bruk i UI/PDF
  }
  
  return percent;
}
ui.addProvetakerBtn.addEventListener('click', () => {
  const name = ui.provetakerName.value.trim();
  if (!name || STRUCT.provetakere.includes(name)) {
    alert('Ugyldig eller duplikat navn.');
    return;
  }
  STRUCT.provetakere.push(name);
  saveJSON(STORE_STRUCT, STRUCT);
  renderProvetakereList();
  refreshProvetakerSelects();
  ui.provetakerName.value = '';
});

function getAnalysisResult(s, type) {
  return s[type]?.result ?? calculateAnalysisResult(s, type);
}

function updateAnalysisResult(s, type) {
  if (!s[type]) {
    s[type] = {
      values: type === 'km' ? [null, null, null, null] : [null, null, null],
      ok: false,
      result: NaN
    };
  }
  const result = calculateAnalysisResult(s, type);
  s[type].result = result;
  const resultId = `${type}Result`;
  const okId = `${type}Ok`;
  if (ui[resultId]) {
    ui[resultId].textContent = isFinite(result) ? `${result.toFixed(1)} %` : '- %';
  }
  const fdv = FDV[s.department]?.[s.itemNumber] || {};
  const kravKey = type.toUpperCase();
  const pass = isFinite(fdv[kravKey]) ? (result <= fdv[kravKey]) : true;
  s[type].ok = pass;
  if (ui[okId]) {
    ui[okId].textContent = pass ? 'OK' : 'Avvik';
  }
  saveSamples();
}
// Add if missing (for editing from info tab)
ui.editProveInfoBtn.addEventListener('click', () => {
  const s = getActiveSample();
  if (s) editSampleInline(s.id);
});
function waterPercent(s) {
  if (s.wetWeight == null || s.dryWeight == null || s.taraWeight == null) return NaN;
  const wetMass = s.wetWeight - s.taraWeight;
  const dryMass = s.dryWeight - s.taraWeight;
  if (dryMass <= 0) return NaN;
  return ((wetMass - dryMass) / dryMass) * 100;
}
function getActiveSample(){
    return samples.find(s=>s.id===selectedSampleId)||null;
}

ui.ferdigCheck.addEventListener('change', () => {
  const s = getActiveSample();
  if (s) {
    s.ferdig = ui.ferdigCheck.checked;
    saveSamples();
    renderSampleList();
  }
});
function updatePreliminaryWeights(s) {
    ui.taraWeight.textContent = s.taraWeight != null ? `${s.taraWeight.toFixed(2)} g` : '- g';
    ui.wetWeight.textContent = s.wetWeight != null ? `${s.wetWeight.toFixed(2)} g` : '- g';
    ui.dryWeight.textContent = s.dryWeight != null ? `${s.dryWeight.toFixed(2)} g` : '- g';
    // Set instruction based on mode
    if (weighingMode === 'none') {
         ui.preliminaryInstruction.textContent = port ? 'Velg veiing: Tara, Våt eller Tørr.' : 'Koble til vekt for å registrere.';
    } else if (weighingMode === 'sieving') {
         const sv = s.sieves[currentSieveIndex];
         ui.preliminaryInstruction.textContent = `Veiing pågår for ${labelForSieve(sv)}.`;
    }
    const moisture = waterPercent(s);
    if (ui.fuktResult) {  // Guard for null
        ui.fuktResult.textContent = isFinite(moisture) ? `${moisture.toFixed(1)} %` : '- %';
    }
}

function renderSampleList(list) {
    // dersom caller sendte inn en liste, bruk den; hvis ikke, bygg fra samples + currentFilters
    let listToRender;
    if (Array.isArray(list)) {
        listToRender = [...list];
    } else {
        // bruk currentFilters for å generere listen dersom noen filter er satt
        const anyFilterSet = currentFilters && Object.values(currentFilters).some(v => v !== null && v !== '' && v !== undefined);
        listToRender = anyFilterSet ? applyFilters(samples) : [...samples];
    }

    ui.sampleList.innerHTML = '';
    if (!listToRender.length) {
        ui.sampleList.innerHTML = '<p class="text-slate-500 text-center p-4">Ingen prøver opprettet.</p>';
        return;
    }
    const inSelectMode = !ui.sortPanel.classList.contains('hidden'); // checkbox synlig når sortpanel er åpent
    listToRender.sort((a,b)=>Number((b.id||'').split('_')[1]||0)-Number((a.id||'').split('_')[1]||0));
    listToRender.forEach(s=>{
        const card=document.createElement('div');
        card.className=`sample-item p-3 mb-2 border-l-4 border-slate-200 bg-slate-50 hover:bg-slate-100 ${s.id===selectedSampleId?'selected':''}`;
        const isExternal = s.department === 'Ekstern';
        const itemNumber = isExternal ? s.customerName : s.itemNumber;
        const itemLabel = isExternal ? s.itemNumber : '';
        const inactiveFDV = !(FDV[s.department] && FDV[s.department][s.itemNumber] && FDV[s.department][s.itemNumber].active);
        const fdvTag = inactiveFDV ? ' <span class="text-[10px] text-amber-600">(inaktiv FDV)</span>' : '';
        let analysisTags = '';
        if (s.sieveLog && s.sieveLog.length > 0) {
            const approval = checkOverallApproval(s);
            const gradColor = approval.ok ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800';
            analysisTags += `<span class="ml-1 px-1 py-0.5 rounded text-xs ${gradColor}">G</span>`;
        }
        ['FLIS', 'LA', 'MD', 'KM'].forEach(a => {
            if (s.analyses && s.analyses.includes(a)) {
                let hasData = false;
                let pass = true;
                const fdv = FDV[s.department]?.[s.itemNumber] || {};
                const kravKey = a === 'FLIS' ? 'flis' : a; // Bruk 'flis' for FLIS (lowercase i FDV)
                if (a === 'FLIS') {
                    const fr = flisPercent(s);
                    hasData = isFinite(fr);
                    if (hasData) {
                        if (fdv[kravKey] !== null && isFinite(fdv[kravKey]) && fr > fdv[kravKey]) {
                            pass = false;
                        } else {
                            pass = true;
                        }
                    }
                } else {
                    const low = a.toLowerCase();
                    hasData = s[low] && isFinite(s[low].result);
                    if (hasData) {
                        if (fdv[kravKey] !== null && isFinite(fdv[kravKey]) && s[low].result > fdv[kravKey]) {
                            pass = false;
                        } else {
                            pass = true;
                        }
                    }
                }
                if (hasData) {
                    const color = pass ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800';
                    analysisTags += `<span class="ml-1 px-1 py-0.5 rounded text-xs ${color}">${a.charAt(0)}</span>`;
                }
            }
        });
        const statusSpan = `<span class="text-xs ${s.ferdig ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'} px-2 py-1 rounded">${s.ferdig ? 'Ferdig' : 'Under behandling'}</span>`;
        const veieSpan = (!s.ferdig && s.sieveLog && s.sieveLog.length)
            ? '<span class="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">Veiedata</span>'
            : '';
        card.innerHTML= `
            <div class="flex items-start justify-between">
                <div class="flex items-start gap-2">
                    <input type="checkbox" class="cmpbox mt-1 ${inSelectMode?'':'hidden'}" data-id="${s.id}">
                    <div class="cursor-pointer" data-open="${s.id}">
                        <div class="font-bold">${s.folgenummer || '(uten navn)'}${fdvTag}${analysisTags}</div>
                        <div class="text-xs text-slate-500">${itemNumber||''} ${itemLabel ? '• ' + itemLabel : ''} • ${s.department||''} • ${s.varestatus||''} ${s.dateTaken?('• '+s.dateTaken):''}</div>
                        <div class="text-xs text-slate-400 mt-1">${s.comment ? 'Kommentar: ' + s.comment : ''}</div>
                    </div>
                </div>

                <!-- Plass for status/veiedata like i det snippet du sendte -->
                <div class="flex flex-col items-end gap-1 ml-3">
                    <div class="flex gap-2 items-center">
                        ${statusSpan}
                        ${veieSpan}
                    </div>

                    <div class="relative">
                        <button class="p-1 rounded hover:bg-slate-200" data-smenu="${s.id}" title="Meny">⋯</button>
                        <div class="dropdown-content" id="smenu-${s.id}">
                            <a href="#" data-edit="${s.id}">Rediger</a>
                            <a href="#" data-del="${s.id}" class="text-red-600">Slett</a>
                        </div>
                    </div>
                </div>
            </div>
        `;
        card.querySelector(`[data-open="${s.id}"]`).addEventListener('click',()=>selectSample(s.id));
        const btn=card.querySelector(`[data-smenu="${s.id}"]`);
        const menu=card.querySelector(`#smenu-${s.id}`);
        btn.addEventListener('click',(e)=>{
            e.stopPropagation();
            document.querySelectorAll('.dropdown-content').forEach(el=>el.classList.remove('show'));
            menu.classList.toggle('show');
        });
        menu.querySelector(`[data-edit="${s.id}"]`).addEventListener('click',(e)=>{
            e.preventDefault();
            menu.classList.remove('show');
            editSampleInline(s.id);
        });
        menu.querySelector(`[data-del="${s.id}"]`).addEventListener('click',(e)=>{
            e.preventDefault();
            menu.classList.remove('show');
            if(confirm(`Slette prøve "${s.folgenummer}"?`)){
                samples = samples.filter(x => x.id !== s.id);
                if (selectedSampleId === s.id) { selectedSampleId = null; showView(ui.welcomeView); }
                saveSamples();
                // bruk renderSampleList() uten arg — det vil nå respektere currentFilters
                renderSampleList();
            }
        });
        ui.sampleList.appendChild(card);
    });
    // aktiver compare-knapp ut fra hukede
    updateCompareState();
}
/* ======= Sikte UI ======= */
function renderSieveList(s){
    ui.sieveList.innerHTML='';
    s.sieves.forEach((sv,idx)=>{
        const e=s.sieveLog.find(l=>l.sieve===sv);
        const row=document.createElement('div');
        row.className=`sieve-item p-2 rounded flex justify-between items-center border`;
        if(e) row.classList.add('done');
        if(idx===currentSieveIndex) row.classList.add('active');
        const removable = sv!==PAN;
        row.innerHTML= `
            <div class="flex items-center gap-2">
                <span>${labelForSieve(sv)}</span>
                ${removable? `<button class="small-x text-red-600 hover:bg-red-50" data-remove="${sv}">✕</button>`:''}
            </div>
            <input type="number" step="0.01" class="sieve-weight-input font-mono text-sm w-24 text-right ${e?'text-slate-900':'text-slate-400'}" value="${e?Number(e.weight).toFixed(2):''}" placeholder="– g" data-sieve-index="${idx}">
        `;
        const input = row.querySelector('.sieve-weight-input');
        input.addEventListener('focus', () => {
            currentSieveIndex=idx;
            weighingMode='sieving';
            resetAuto();
            ui.preliminaryInstruction.textContent=`Klar for vekt for ${labelForSieve(sv)} (Tastatur/Vekt).`;
            renderSieveList(s); // refresh active state
            updateModeUI(registerMode); // ensure keyboard buttons are shown if in keyboard mode
        });
        input.addEventListener('change', (e) => {
            const val = parseFloat(e.target.value.replace(',', '.'));
            if (isNaN(val)) {
                 s.sieveLog=s.sieveLog.filter(l=>l.sieve!==sv);
                 e.target.value = '';
            } else {
                logSieveWeight(val, true, false); // true = force log, false = don't advance index
            }
            // move focus to next input if not PAN
            if (sv !== PAN && !isNaN(val) && registerMode === 'keyboard') {
                const nextIndex = idx + 1;
                if (nextIndex < s.sieves.length) {
                    const nextInput = ui.sieveList.querySelector(`input[data-sieve-index="${nextIndex}"]`);
                    if (nextInput) nextInput.focus();
                } else {
                    // last sieve, go to pan
                     const panInput = ui.sieveList.querySelector(`input[data-sieve-index="${s.sieves.length-1}"]`);
                    if (panInput) panInput.focus();
                }
            }
            saveSamples();
            renderSieveList(s);
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Tab' || e.key === 'Enter') {
                if (e.key === 'Enter') e.preventDefault(); // Only prevent ENTER's default behavior
                // trigger change event to save the value first
                const changeEvent = new Event('change');
                input.dispatchEvent(changeEvent);
                // Then move focus
                if (registerMode === 'keyboard' || e.key === 'Tab') {
                    const nextIndex = idx + 1;
                    if (nextIndex < s.sieves.length) {
                         const nextInput = ui.sieveList.querySelector(`input[data-sieve-index="${nextIndex}"]`);
                        if (nextInput) nextInput.focus();
                    } else {
                        input.blur(); // Unfocus if last
                    }
                }
            }
        });
        if(removable){
            row.querySelector('[data-remove]').addEventListener('click',(e)=>{
                e.stopPropagation();
                s.sieves=s.sieves.filter(x=>x!==sv);
                s.sieveLog=s.sieveLog.filter(x=>x.sieve!==sv);
                if(currentSieveIndex>=s.sieves.length) currentSieveIndex=s.sieves.length-1;
                saveSamples();
                renderSieveList(s);
            });
        }
        ui.sieveList.appendChild(row);
    });
}
ui.addSieveBtn.addEventListener('click',()=>{
    const s=getActiveSample();
    if(!s) return;
    const v=parseFloat(ui.addSieveInput.value.replace(',','.'));
    if(isNaN(v)||v<=0){ alert('Ugyldig siktstørrelse.'); return; }
    const nums=s.sieves.filter(x=>x!==PAN);
    if(!nums.includes(v)) nums.push(v);
    s.sieves=uniqueSievesDesc([...nums,PAN]);
    saveSamples();
    renderSieveList(s);
    ui.addSieveInput.value='';
});
ui.startSieveBtn.addEventListener('click',()=>{
    const s=getActiveSample();
    if(!s) return;
    if(!s.sieves.length){ alert('Ingen sikter.'); return; }
    currentSieveIndex=0;
    resetAuto();
    const first=s.sieves[0];
    const ask = first!==PAN ? confirm(`Er det materiale på det øverste siktet (${labelForSieve(first)})?\n\nOK = Ja · Avbryt = Nei`) : true;
    weighingMode='sieving';
    if(!ask && first !== PAN){
        logSieveWeight(0.00, true, true);
    } else {
        ui.preliminaryInstruction.textContent=`Veiing pågår for ${labelForSieve(first)}.`;
        const firstInput = ui.sieveList.querySelector(`input[data-sieve-index="0"]`);
        if (firstInput) firstInput.focus();
    }
    renderSieveList(s);
});
function logSieveWeight(w, force=false, advance=true){
    const s=getActiveSample();
    if(!s || currentSieveIndex<0) return;
    if (!port && registerMode !== 'keyboard' && !force) return;
    const sv=s.sieves[currentSieveIndex];
    const ex=s.sieveLog.find(l=>l.sieve===sv);
    if(ex) ex.weight=round2(w);
    else s.sieveLog.push({sieve:sv,weight:round2(w)});
    saveSamples();
    if (advance) {
        currentSieveIndex++;
        if(currentSieveIndex>=s.sieves.length){
            weighingMode='none';
            currentSieveIndex=-1;
            ui.preliminaryInstruction.textContent='Sikteanalyse fullført!';
            updateModeUI(registerMode);
        } else {
            ui.preliminaryInstruction.textContent=`Veiing pågår for ${labelForSieve(s.sieves[currentSieveIndex])}.`;
            if (registerMode !== 'keyboard') {
                const nextInput = ui.sieveList.querySelector(`input[data-sieve-index="${currentSieveIndex}"]`);
                if (nextInput) nextInput.focus();
            }
        }
        renderSieveList(s);
    }
    lastCaptured=w;
    waitingForChange=true;
    stableStartWeight=null;
    stableStartTime=null;
}
/* ======= % gjennomgang & FDV-sjekk ======= */
function weightFor(s,sv){
    const e=s.sieveLog.find(l=>l.sieve===sv);
    return e? Number(e.weight):null;
}
function initialMass(s) {
    if (s.dryWeight != null && s.taraWeight != null) {
        return s.dryWeight - s.taraWeight;
    }
    return null;
}
function totalMass(s) {
    const initial = initialMass(s);
    const pan = weightFor(s, PAN) || 0;
    return initial != null ? initial : pan;
}
/* ======= Oppdater sieveLoss (samme, men bruk i visning kun hvis relevant) ======= */
function sieveLoss(s) {
    const initial = initialMass(s);
    const pan = weightFor(s, PAN) || 0;
    return initial != null ? initial - pan : 0;
}
/* ======= Oppdater percentPassing (hvis vasket: total = pan + loss) ======= */
function percentPassing(s) {
    let total = weightFor(s, PAN) || 0;
    const loss = sieveLoss(s);
    if (s.erVasket) {
        total += loss; // Legg loss til total hvis vasket (korriger 0.063 %)
    }
    const sievesWithoutPan = s.sieves.filter(sv => sv !== PAN).sort((a, b) => b - a);
    const result = sievesWithoutPan.map(sv => {
        const w = weightFor(s, sv) || 0;
        const pctPassing = total > 0 ? (total - w) / total * 100 : 0;
        return { sieve: sv, pct: Math.max(0, pctPassing) };
    });
    return result;
}
function checkSieveAgainstFDV(sieve, pct, fdv){
    if(!fdv || !fdv.active) return 'ok'; // Alltid 'ok' hvis ingen aktiv FDV (grønn)
    const sv = sieve;
    let req = fdv.sieveReq?.find(r => Math.abs(r.sieve - sv) < 1e-6);
    if (Math.abs(sv - 0.063) < 1e-6) {
        // Lag req kun hvis finstoff har effektive krav (min >0 eller max <100)
        const hasFinMin = Number.isFinite(fdv.finstoffMin) && fdv.finstoffMin > 0;
        const hasFinMax = Number.isFinite(fdv.finstoffMax) && fdv.finstoffMax < 100;
        if (hasFinMin || hasFinMax) {
            req = req || {sieve: 0.063, min: hasFinMin ? fdv.finstoffMin : null, max: hasFinMax ? fdv.finstoffMax : null};
        }
    }
    // Sjekk om req har effektive krav
    const hasEffectiveMin = req && Number.isFinite(req.min) && req.min > 0;
    const hasEffectiveMax = req && Number.isFinite(req.max) && req.max < 100;
    if (!hasEffectiveMin && !hasEffectiveMax) {
        return 'ok'; // Ingen effektive krav → automatisk ok
    }
    let ok = true;
    if (hasEffectiveMin && pct < req.min - 1e-9) ok = false;
    if (hasEffectiveMax && pct > req.max + 1e-9) ok = false;
    return ok ? 'ok' : 'avvik';
}
function checkOverallApproval(s, overrideFdv = null){
    const fdv = overrideFdv || FDV[s.department]?.[s.itemNumber] || {};
    const hasActiveFDV = fdv.active;
    // hasSieveReq: Sjekk om det finnes minst ett effektivt krav (min >0 eller max <100)
    const hasSieveReq = hasActiveFDV && (
        (fdv.sieveReq || []).some(r => (Number.isFinite(r.min) && r.min > 0) || (Number.isFinite(r.max) && r.max < 100)) ||
        (Number.isFinite(fdv.finstoffMin) && fdv.finstoffMin > 0) ||
        (Number.isFinite(fdv.finstoffMax) && fdv.finstoffMax < 100)
    );
    const pctResults = percentPassing(s);
    let sieveOk = true;
    let sieveReason = '';
    let otherReasons = [];
    let hasSieveDev = false;
    if (hasSieveReq) {
        pctResults.forEach(p => {
            const status = checkSieveAgainstFDV(p.sieve, p.pct, fdv);
            if (status === 'avvik') {
                sieveOk = false;
                if (!hasSieveDev) {
                    hasSieveDev = true;
                    const req = fdv.sieveReq?.find(r => Math.abs(r.sieve - p.sieve) < 1e-6) ||
                        (Math.abs(p.sieve - 0.063) < 1e-6 ? {min: fdv.finstoffMin, max: fdv.finstoffMax} : null);
                    let desc = 'Utenfor min/maks';
                    if (req) {
                        if (Number.isFinite(req.min) && req.min > 0 && p.pct < req.min) desc = `Under min (${req.min}%)`;
                        else if (Number.isFinite(req.max) && req.max < 100 && p.pct > req.max) desc = `Over maks (${req.max}%)`;
                    }
                    sieveReason = `${labelForSieve(p.sieve)} (${p.pct.toFixed(1)} %): ${desc}`;
                }
            }
        });
    }
    let reason = '';
    if (!hasActiveFDV) {
        reason = 'Ingen aktiv FDV – automatisk godkjent';
    } else if (!hasSieveReq) {
        reason = 'ingen krav – automatisk godkjent';
    } else {
        // Kun sjekk loss hvis det finnes effektive krav
        const loss = sieveLoss(s);
        const initial = initialMass(s);
        const lossPct = initial > 0 ? (loss / initial) * 100 : 0;
        if (!s.erVasket && lossPct > 1) {
            otherReasons.push(`Sikte tap: ${loss.toFixed(2)} g`);
            otherReasons.push(`Sikte tap over 1% (${lossPct.toFixed(1)}%)`);
        }
        if (!sieveOk) {
            reason = sieveReason;
        }
        if (otherReasons.length > 0) {
            if (reason) reason += '\n';
            reason += otherReasons.join('\n');
        }
    }
    const ok = !hasSieveReq || (sieveOk && otherReasons.length === 0);
    return { ok, reason };
}
/* ======= Flis ======= */
function renderFlisLists(s){
    ui.flisLeftList.innerHTML='';
    ui.flisRightList.innerHTML='';
    FLIS_LEFT.forEach((lbl, idx)=>{
        const val=s.flis?.left?.[idx];
        const row=document.createElement('div');
        row.className=`sieve-item p-2 rounded flex justify-between items-center border`;
        if(flisSel && flisSel.side==='left' && flisSel.idx===idx) row.classList.add('active');
        row.innerHTML=`<span>${lbl} mm</span><span class="font-mono text-sm ${val!=null?'text-slate-900':'text-slate-400'}">${val!=null?Number(val).toFixed(2)+' g':'—'}</span>`;
        row.addEventListener('click',()=>{
            flisSel={side:'left', idx};
            weighingMode='flis';
            resetAuto();
            renderFlisLists(s); // refresh active state
            updateModeUI(registerMode);
        });
        ui.flisLeftList.appendChild(row);
    });
    FLIS_RIGHT.forEach((lbl, idx)=>{
        const val=s.flis?.right?.[idx];
        const row=document.createElement('div');
        row.className=`sieve-item p-2 rounded flex justify-between items-center border`;
        if(flisSel && flisSel.side==='right' && flisSel.idx===idx) row.classList.add('active');
        row.innerHTML=`<span>${lbl} mm</span><span class="font-mono text-sm ${val!=null?'text-slate-900':'text-slate-400'}">${val!=null?Number(val).toFixed(2)+' g':'—'}</span>`;
        row.addEventListener('click',()=>{
            flisSel={side:'right', idx};
            weighingMode='flis';
            resetAuto();
            renderFlisLists(s); // refresh active state
            updateModeUI(registerMode);
        });
        ui.flisRightList.appendChild(row);
    });
}
function flisPercent(s){
    if(!s.flis) return NaN;
    let sum1=0,sum2=0, have=false;
    for(let i=0;i<FLIS_LEFT.length;i++){
        const v1=s.flis.left[i], v2=s.flis.right[i];
        if(v1!=null && v1>0 && v2!=null && v2>=0){
            sum1+=v1;
            sum2+=v2;
            have=true;
        }
    }
    if(!have || sum1<=0) return NaN;
    return (sum2/sum1)*100;
}
function flisPercent(s){
    if(!s.flis) return NaN;
    let sum1=0,sum2=0, have=false;
    for(let i=0;i<FLIS_LEFT.length;i++){
        const v1=s.flis.left[i], v2=s.flis.right[i];
        if(v1!=null && v1>0 && v2!=null && v2>=0){
            sum1+=v1;
            sum2+=v2;
            have=true;
        }
    }
    if(!have || sum1<=0) return NaN;
    return (sum2/sum1)*100;
}
function updateFlisResult(s){
    const p=flisPercent(s);
    ui.flisResult.textContent=isFinite(p)? `${p.toFixed(1)} %`:'– %';
}
/* ======= Analysis Lists (LA, MD, KM) ======= */
function renderAnalysisList(s, type){
    const labels = type === 'la' ? LA_LABELS : (type === 'md' ? MD_LABELS : KM_LABELS);
    const listId = `${type}List`;
    const okId = `${type}Ok`;
    const resultId = `${type}Result`;
    ui[listId].innerHTML = '';
    labels.forEach((lbl, idx) => {
        const val = s[type]?.values?.[idx];
        const row = document.createElement('div');
        row.className = `sieve-item p-2 rounded flex justify-between items-center border`;
        if (analysisSel && analysisSel.type === type && analysisSel.idx === idx) row.classList.add('active');
        row.innerHTML = `<span>${lbl}</span><span class="font-mono text-sm ${val!=null?'text-slate-900':'text-slate-400'}">${val!=null?Number(val).toFixed(2)+' g':'—'}</span>`;
        row.addEventListener('click', () => {
            analysisSel = {type, idx};
            weighingMode = type;
            resetAuto();
            renderAnalysisList(s, type); // refresh active state
            updateModeUI(registerMode);
        });
        ui[listId].appendChild(row);
    });
}
/* ======= Tabs + analyser-tillegg ======= */
ui.tabGrad.addEventListener('click',()=>{
    ui.tabGrad.classList.add('tab-btn-active');
    [ui.tabProveInfo, ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM, ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    ui.gradSection.classList.remove('hidden');
    [ui.proveInfoSection, ui.flisSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
    weighingMode='none';
    resetAuto();
    updateModeUI(registerMode);
});
ui.tabFlis.addEventListener('click',()=>{
    ui.tabFlis.classList.add('tab-btn-active');
    [ui.tabProveInfo, ui.tabGrad, ui.tabLA, ui.tabMD, ui.tabKM, ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    ui.flisSection.classList.remove('hidden');
    [ui.proveInfoSection, ui.gradSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
    weighingMode='none';
    resetAuto();
    updateModeUI(registerMode);
    const s=getActiveSample();
    if(s) renderFlisLists(s);
});
ui.tabLA.addEventListener('click', () => {
    ui.tabLA.classList.add('tab-btn-active');
    [ui.tabProveInfo, ui.tabGrad, ui.tabFlis, ui.tabMD, ui.tabKM,ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    ui.laSection.classList.remove('hidden');
    [ui.proveInfoSection, ui.gradSection, ui.flisSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
    weighingMode = 'none';
    resetAuto();
    updateModeUI(registerMode);
    const s = getActiveSample();
    if (s) renderAnalysisList(s, 'la');
});
ui.tabMD.addEventListener('click', () => {
    ui.tabMD.classList.add('tab-btn-active');
    [ui.tabProveInfo, ui.tabGrad, ui.tabFlis, ui.tabLA, ui.tabKM,ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    ui.mdSection.classList.remove('hidden');
    [ui.proveInfoSection, ui.gradSection, ui.flisSection, ui.laSection, ui.kmSection,ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
    weighingMode = 'none';
    resetAuto();
    updateModeUI(registerMode);
    const s = getActiveSample();
    if (s) renderAnalysisList(s, 'md');
});
ui.tabKM.addEventListener('click', () => {
    ui.tabKM.classList.add('tab-btn-active');
    [ui.tabProveInfo, ui.tabGrad, ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    ui.kmSection.classList.remove('hidden');
    [ui.proveInfoSection, ui.gradSection, ui.flisSection, ui.laSection, ui.mdSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
    weighingMode = 'none';
    resetAuto();
    updateModeUI(registerMode);
    const s = getActiveSample();
    if (s) renderAnalysisList(s, 'km');
});
ui.tabfukt.addEventListener('click', () => {
    ui.tabfukt.classList.add('tab-btn-active');
    [ui.tabProveInfo, ui.tabGrad, ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM].forEach(tab => tab.classList.remove('tab-btn-active'));
    ui.fuktSection.classList.remove('hidden');
    [ui.proveInfoSection, ui.gradSection, ui.flisSection, ui.laSection, ui.mdSection,ui.kmSection].forEach(sec => sec.classList.add('hidden'));
    weighingMode = 'none';
    resetAuto();
    updateModeUI(registerMode);
 
});

ui.selectAllBtn.addEventListener('click', () => {
    const boxes = document.querySelectorAll('.cmpbox:not(.hidden)'); // Kun synlige (filtrerte) checkboxes
    const allChecked = Array.from(boxes).every(box => box.checked);
    const shouldCheck = !allChecked; // Hvis alle er huket av, sett til false (fjern); ellers true (huk av)

    boxes.forEach(box => {
        box.checked = shouldCheck;
    });

    updateCompareState(); // Oppdater knappetekst og andre states
});

ui.exportCsvBtn.addEventListener('click', () => {
    const checkedIds = [...document.querySelectorAll('.cmpbox:checked')].map(b => b.dataset.id);
    let exportList;
    if (checkedIds.length > 0) {
        exportList = samples.filter(s => checkedIds.includes(s.id));
    } else {
        exportList = applyFilters(samples); // Filtrert hvis ingen huket
    }
    if (exportList.length === 0) {
        alert('Ingen prøver å eksportere.');
        return;
    }
    exportToCsv(exportList);
});



function exportToCsv(list) {
    // Samle alle unike sikter (descending)
    const allSieves = new Set();
    list.forEach(s => {
        percentPassing(s).forEach(p => allSieves.add(p.sieve));
    });
    const sieves = [...allSieves].sort((a, b) => b - a); // Størst til minst

    // Analyser (FLIS, LA, KM, MD)
    const analyses = ['FLIS', 'LA', 'KM', 'MD'];

    // Header
    let csv = 'Følgenummer,Fraksjon,Varestatus,Dato,Prøvetaker,Status';
    sieves.forEach(sv => csv += `,${labelForSieve(sv)} %`);
    csv += ',Godkjent (sikter)';
    analyses.forEach(ana => csv += `,${ana} %`);
    csv += ',Godkjent (analyser)\n';

    // Data-rader
    list.forEach(s => {
        const pctResults = percentPassing(s);
        let row = `${s.folgenummer || ''},${s.itemNumber || ''},${s.varestatus || ''},${s.dateTaken || ''},${s.provetaker || ''},${s.ferdig ? 'Ferdig' : 'Under behandling'}`;
        
        // Sikter %
        sieves.forEach(sv => {
            const p = pctResults.find(res => Math.abs(res.sieve - sv) < 1e-6);
            row += `,${p ? p.pct.toFixed(1) : ''}`;
        });
        
        // Godkjent sikter
        const approval = checkOverallApproval(s);
        row += `,${approval.ok ? 'Ja' : 'Nei'}`;
        
        // Analyser %
        analyses.forEach(ana => {
            let res;
            if (ana === 'FLIS') res = flisPercent(s);
            else res = getAnalysisResult(s, ana.toLowerCase());
            row += `,${isFinite(res) ? res.toFixed(1) : ''}`;
        });
        
        // Godkjent analyser
        const analysesOk = checkAnalysesApproval(s);
        row += `,${analysesOk ? 'Ja' : 'Nei'}\n`;
        
        csv += row;
    });

    // Gjennomsnitt-rader (kun for numeriske kolonner)
    const avgs = getAverages(list); // Bruk din eksisterende getAverages-funksjon (som nå inkluderer analyser)
    let avgRow = 'Gjennomsnitt,, , , , ';
    sieves.forEach(sv => {
        const avg = avgs[sv];
        avgRow += `,${avg != null ? avg.toFixed(1) : ''}`;
    });
    avgRow += ', '; // Hopp over godkjent sikter
    analyses.forEach(ana => {
        const lowerAna = ana.toLowerCase();
        const avg = avgs[lowerAna];
        avgRow += `,${avg != null ? avg.toFixed(1) : ''}`;
    });
    avgRow += ', \n'; // Hopp over godkjent analyser
    csv += avgRow;

    // Last ned CSV
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'prove_eksport.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function switchToTab(tabName) {
  let tabBtn, section;
  switch (tabName) {
    case 'flis':
      tabBtn = ui.tabFlis;
      section = ui.flisSection;
      break;
    // Legg til flere om nødvendig, f.eks. 'grad', 'la', etc.
    default:
      return; // Gjør ingenting hvis ugyldig
  }
  if (tabBtn && section) {
    // Simuler klikk: Fjern active fra andre, legg til på denne
    [ui.tabProveInfo, ui.tabGrad, ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM, ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
    tabBtn.classList.add('tab-btn-active');
    [ui.proveInfoSection, ui.gradSection, ui.flisSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
    section.classList.remove('hidden');
    weighingMode = 'none';  // Reset hvis nødvendig
    resetAuto();
    updateModeUI(registerMode);
    // Oppdater innhold hvis nødvendig
    if (tabName === 'flis') {
      const s = getActiveSample();
      if (s) renderFlisLists(s);
    }
  }
}

function updateMoreAnalysesMenuItems() {
    const s = getActiveSample();
    if (!s) return;
    const items = ui.moreAnalysesMenu.querySelectorAll('[data-add]');
    items.forEach(item => {
        const type = item.dataset.add;
        let displayName;
        switch (type) {
            case 'FLIS':
                displayName = 'Flis';
                break;
            case 'Fukt':
                displayName = 'Fukt';
                break;
            default:
                displayName = type;
        }
        if (s.analyses.includes(type)) {
            item.textContent = `Fjern ${displayName}`;
        } else {
            item.textContent = `Legg til ${displayName}`;
        }
    });
}
ui.moreAnalysesBtn.addEventListener('click',(e)=>{
    e.stopPropagation();
    updateMoreAnalysesMenuItems();
    ui.moreAnalysesMenu.classList.toggle('show');
});
ui.moreAnalysesMenu.addEventListener('click',(e)=>{
    const btn = e.target.closest('[data-add]');
    if(!btn) return;
    const type = btn.dataset.add;
    const s=getActiveSample();
    if(!s) return;
    if(s.analyses.includes(type)){
        // Fjern analyse
        s.analyses = s.analyses.filter(a => a !== type);
        let tab;
        switch (type) {
            case 'FLIS':
                tab = ui.tabFlis;
                s.flis = { left: FLIS_LEFT.map(()=>null), right: FLIS_RIGHT.map(()=>null), ok: false };
                break;
            case 'LA':
                tab = ui.tabLA;
                s.la = { values: [null, null, null], ok: false, result: NaN };
                break;
            case 'MD':
                tab = ui.tabMD;
                s.md = { values: [null, null, null], ok: false, result: NaN };
                break;
            case 'KM':
                tab = ui.tabKM;
                s.km = { values: [null, null, null, null], ok: false, result: NaN };
                break;
            case 'Fukt':
                tab = ui.tabfukt;
                // Ingen spesifikk data å nullstille for Fukt
                break;
            default:
                return;
        }
        tab.classList.add('hidden');
        // Bytt til gradering hvis den fjernede var aktiv
        if (!ui.gradSection.classList.contains('hidden')) {
            // Allerede på gradering
        } else {
            ui.tabGrad.click();
        }
    } else {
        // Legg til analyse
        s.analyses.push(type);
        let tab;
        switch (type) {
            case 'FLIS':
                tab = ui.tabFlis;
                tab.click();
                break;
            case 'LA':
                tab = ui.tabLA;
                tab.click();
                break;
            case 'MD':
                tab = ui.tabMD;
                tab.click();
                break;
            case 'KM':
                tab = ui.tabKM;
                tab.click();
                break;
            case 'Fukt':
                tab = ui.tabfukt;
                tab.click();
                break;
            default:
                return;
        }
        tab.classList.remove('hidden');
    }
    saveSamples();
    updateMoreAnalysesMenuItems(); // Oppdater menytekst etter endring
    ui.moreAnalysesMenu.classList.remove('show'); // Lukk menyen etter klikk
});
/* ======= “Første i mnd” for Auto-Flis ======= */
function isFirstOfMonthForFlis(department, fraction) {
  const now = new Date();
  const currentYearMonth = `${now.getFullYear()}-${now.getMonth() + 1}`; // f.eks. "2025-10"
  // Filtrer samples for samme department, fraction, og måned
  const relevantSamples = samples.filter(s =>
    s.department === department &&
    s.itemNumber === fraction &&
    s.dateTaken && s.dateTaken.startsWith(currentYearMonth)
  );
  // Endret: Sjekk bare om noen har FLIS i analyses (ikke om fullført/ok)
  const hasFlis = relevantSamples.some(s => s.analyses.includes('FLIS'));
  return !hasFlis; // True hvis ingen har FLIS enda denne måneden
}
/* ======= Rapport (.txt / .pdf) ======= */

ui.saveTxtBtn.addEventListener('click',()=>{
    const s=getActiveSample();
    if(!s) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt',format:'a4'});
    const m=36;
    let y=m;
    const pageHeight = doc.internal.pageSize.getHeight();
    const bottomMargin = 36;
    const imgData = SETTINGS.logoDataURL;
    if (imgData) {
        const tempImg = new Image();
        tempImg.onload = function() {
            const maxLogoHeight = 75;
            const maxLogoWidth = 1000;
            const ratio = tempImg.width / tempImg.height;
            let actualHeight = maxLogoHeight;
            let actualWidth = maxLogoHeight * ratio;
            if (actualWidth > maxLogoWidth) {
                actualWidth = maxLogoWidth;
                actualHeight = maxLogoWidth / ratio;
            }
            doc.addImage(imgData, 'PNG', m, y, actualWidth, actualHeight);
            y += actualHeight + 10;
            y = Math.max(y, 80); // Ensure minimal space from top if logo is small
            generateKladdeArkContent(doc, s, m, y, pageHeight, bottomMargin);
        };
        tempImg.onerror = function() {
            generateKladdeArkContent(doc, s, m, y, pageHeight, bottomMargin);
        };
        tempImg.src = imgData;
    } else {
        generateKladdeArkContent(doc, s, m, y, pageHeight, bottomMargin);
    }
});

function generateKladdeArkContent(doc, s, m, y, pageHeight, bottomMargin) {
    doc.setFont('helvetica','bold');
    doc.setFontSize(16);
    doc.text('KLADDE ARK', m, y);
    y += 20;
    doc.setFont('helvetica','normal');
    doc.setFontSize(10);

    // Prøveinfo
    doc.setFont('helvetica','bold');
    doc.text('Prøveinformasjon:', m, y);
    y += 16;
    doc.setFont('helvetica','normal');
    doc.text(`Følgenummer: ${s.folgenummer || '-'}`, m, y); y += 16;
    doc.text(`Labsys nr.: ${s.labsysNr || '-'}`, m, y); y += 16;
    doc.text(`Dato tatt ut: ${s.dateTaken || '-'}`, m, y); y += 16;
    doc.text(`Avdeling: ${s.department || '-'}`, m, y); y += 16;
    doc.text(`Varestatus: ${s.varestatus || '-'}`, m, y); y += 16;
    doc.text(`Fraksjon: ${(s.department === 'Ekstern' ? s.customerName : s.itemNumber) || '-'}`, m, y); y += 16;
    doc.text(`Prøvetaker: ${s.provetaker || '-'}`, m, y); y += 16;
    doc.text(`Kommentar: ${s.comment || '-'}`, m, y); y += 16;
    doc.text(`Vasket: ${s.erVasket ? 'Ja' : 'Nei'}`, m, y); y += 16;

    // Fukt values (if any non-null)
    if (s.taraWeight != null || s.wetWeight != null || s.dryWeight != null) {
        doc.setFont('helvetica','bold');
        doc.text('Fukt:', m, y);
        y += 16;
        doc.setFont('helvetica','normal');
        if (s.taraWeight != null) doc.text(`Tara: ${s.taraWeight.toFixed(2)} g`, m, y); y += 16;
        if (s.wetWeight != null) doc.text(`Våt vekt: ${s.wetWeight.toFixed(2)} g`, m, y); y += 16;
        if (s.dryWeight != null) doc.text(`Tørr vekt: ${s.dryWeight.toFixed(2)} g`, m, y); y += 16;
        const moisture = waterPercent(s);
        doc.text(`Fuktinnhold: ${isFinite(moisture) ? moisture.toFixed(1) + ' %' : '-'}`, m, y); y += 16;
    }

    // Flis values (høyre og venstre inline, only cells with values)
    if (s.analyses.includes('FLIS') && s.flis) {
        doc.setFont('helvetica','bold');
        doc.text('Flis (kvadrat sikt - venstre | stav sikt - høyre):', m, y);
        y += 16;
        doc.setFont('helvetica','normal');
        FLIS_LEFT.forEach((leftLbl, idx) => {
            const leftVal = s.flis.left[idx];
            const rightVal = s.flis.right[idx];
            const rightLbl = FLIS_RIGHT[idx];
            if (leftVal != null || rightVal != null) {
                let flisText = `${leftLbl} mm: (${leftVal != null ? leftVal.toFixed(2) : '-'} g) - ${rightLbl} mm: ${rightVal != null ? rightVal.toFixed(2) : '-'} g`;
                doc.text(flisText.trim(), m, y);
                y += 16;
            }
        });
        const fr = flisPercent(s);
        doc.text(`Flisresultat: ${isFinite(fr) ? fr.toFixed(1) + ' %' : '-'}`, m, y); y += 16;
    }

    // KM, LA, MD results (inline as column but single line each)
    ['la', 'md', 'km'].forEach(type => {
        const upperType = type.toUpperCase();
        if (s.analyses.includes(upperType) && s[type] && s[type].values.some(v => v != null)) {
            doc.setFont('helvetica','bold');
            doc.text(`${upperType}:`, m, y);
            y += 16;
            doc.setFont('helvetica','normal');
            const labels = type === 'la' ? LA_LABELS : (type === 'md' ? MD_LABELS : KM_LABELS);
            let resultText = '';
            labels.forEach((lbl, idx) => {
                const val = s[type].values[idx];
                if (val != null) {
                    resultText += `${lbl}: ${val.toFixed(2)} g `;
                }
            });
            doc.text(resultText.trim(), m, y); y += 16;
            const result = getAnalysisResult(s, type);
            doc.text(`Resultat: ${isFinite(result) ? result.toFixed(1) + ' %' : '-'}`, m, y); y += 16;
        }
    });

    // Note at the end (no signature)
    y += 20;
    

    // Date fixed to bottom
    doc.text(`Dato: ${todayNO()}`, m, pageHeight - bottomMargin);

    doc.save(`${s.folgenummer}-${s.department}-${s.itemNumber}-${s.varestatus}-(kladd).pdf`);
}
ui.savePdfBtn.addEventListener('click',()=>{
    const s=getActiveSample();
    if(!s) return;
    const fdv = FDV[s.department]?.[s.itemNumber] || {};
    const { jsPDF }=window.jspdf;
    const doc=new jsPDF({unit:'pt',format:'a4'});
    const includeStats = document.getElementById('includeYearStats').checked;
    const m=36;
    let y=m;
    const pan = weightFor(s, PAN) || 0;
    const initial = initialMass(s);
    const loss = sieveLoss(s);
    const pctResults=percentPassing(s);
    const approval = checkOverallApproval(s);
    const imgData = SETTINGS.logoDataURL;
    if (imgData) {
        const tempImg = new Image();
        tempImg.onload = function() {
            const maxLogoHeight = 75;
            const maxLogoWidth = 1000;
            const ratio = tempImg.width / tempImg.height;
            let actualHeight = maxLogoHeight;
            let actualWidth = maxLogoHeight * ratio;
            if (actualWidth > maxLogoWidth) {
                actualWidth = maxLogoWidth;
                actualHeight = maxLogoWidth / ratio;
            }
            doc.addImage(imgData, 'PNG', m, y, actualWidth, actualHeight);
            y += actualHeight + 10;
            y = Math.max(y, 80); // Ensure minimal space from top if logo is small
            generateReportContent(doc, s, fdv, pan, pctResults, approval, m, y, includeStats);
        };
        tempImg.onerror = function() {
            generateReportContent(doc, s, fdv, pan, pctResults, approval, m, y, includeStats);
        };
        tempImg.src = imgData;
    } else {
        generateReportContent(doc, s, fdv, pan, pctResults, approval, m, y, includeStats);
    }
});
function generateReportContent(doc, s, fdv, _pan, pctResults, approval, m, y, includeStats = false){
    doc.setFont('helvetica','bold');
    doc.setFontSize(16);
    doc.text('PRØVERAPPORT', m,y);
    y+=20;
    doc.setFont('helvetica','normal');
    doc.setFontSize(10);
    const loss = sieveLoss(s);
    const initial = initialMass(s);
    const lossPct = initial > 0 ? (loss / initial) * 100 : 0;
 
    const isExternal = s.department === 'Ekstern';
    const itemNumber = isExternal ? s.customerName : s.itemNumber;
    const itemLabel = isExternal ? s.itemNumber : '';
    const moisture = waterPercent(s);
    const col1 = m;
    const col2 = m + 120;
    const col3 = m + 280;
    const col4 = m + 400;
    doc.text('Følgenummer:', col1, y);
    doc.text(s.folgenummer||'-', col2, y);
    doc.text('Labsys nr.:', col3, y);
    doc.text(s.labsysNr||'-', col4, y);
    y+=16;
    doc.text('Avdeling:', col1, y);
    doc.text(s.department|| "-", col2, y);
    doc.text('Fraksjon:', col3, y);
    doc.text(itemNumber||'-', col4, y);
    y+=16;
    if (isExternal) {
        doc.text('Produkt:', col1, y);
        doc.text(itemLabel || '-', col2, y);
        y+=16;
    }
    doc.text('Varestatus:', col1, y);
    doc.text(s.varestatus||'-', col2, y);
    y+=16;
    doc.text('Dato tatt ut:', col1, y);
    doc.text(s.dateTaken||'-', col2, y);
    doc.text('Dato rapportert:', col3, y);
    doc.text(s.date||'-', col4, y);
    y+=16;
    doc.text('Fuktinnhold:', col1, y);
    doc.text(isFinite(moisture) ? moisture.toFixed(1) + ' %' : '-', col2, y);
 
    doc.text('Total masse:', col3, y);
    doc.text(totalMass(s).toFixed(2) + ' g', col4, y);
    if (lossPct > 1) {
        y+=16;
        doc.text('Sikte tap:', col1, y);
        doc.text(loss.toFixed(2) + ' g', col2, y);
    }
    y+=16;
    doc.setFont('helvetica','bold');
    doc.setTextColor(34, 34, 34);
    doc.text('Sikteanalyse (% gjennomgang)',m,y);
    y+=20;
    doc.setFont('helvetica','normal');
    doc.text('Sikt (mm)',m,y);
    doc.text('% gjennomgang',m+140,y);
    y+=10;
    doc.line(m,y,m+250,y);
    y+=15;
    pctResults.forEach(p=>{
        doc.setFont('helvetica','normal');
        const status = checkSieveAgainstFDV(p.sieve, p.pct, fdv);
        doc.setTextColor(34, 34, 34); // Slate 800 for sieve label
        doc.text(labelForSieve(p.sieve),m,y);
        doc.setTextColor(status === 'ok' ? 5 : (status === 'avvik' ? 220 : 34), status === 'ok' ? 150 : (status === 'avvik' ? 38 : 34), status === 'ok' ? 105 : (status === 'avvik' ? 38 : 34));
        doc.text(p.pct!=null?p.pct.toFixed(1)+' %':'-',m+140,y);
        y+=14;
    });
    doc.setTextColor(34, 34, 34); // Reset color after table
    let analysesLines = [];
    const fr = flisPercent(s);
    if (s.analyses.includes('FLIS') && isFinite(fr)) {
        let add = isFinite(fdv.flis) && fdv.flis != null ? ` (<= ${fdv.flis}%)` : '';
        const status = isFinite(fdv.flis) && fdv.flis != null ? (fr > fdv.flis ? 'avvik' : 'ok') : 'ok';
        analysesLines.push({ text: `Flis: ${fr.toFixed(1)} %${add}`, color: status === 'ok' ? [5, 150, 105] : (status === 'avvik' ? [220, 38, 38] : [34, 34, 34]) });
    }
    ['la','md','km'].forEach(k=>{
        if(s.analyses.includes(k.toUpperCase()) && isFinite(s[k].result)){
            const krav = isFinite(fdv[k.toUpperCase()]) && fdv[k.toUpperCase()] != null ? ` (<= ${fdv[k.toUpperCase()]})` : '';
            const status = isFinite(fdv[k.toUpperCase()]) && fdv[k.toUpperCase()] != null ? (s[k].result > fdv[k.toUpperCase()] ? 'avvik' : 'ok') : 'ok';
            let extra = '';
            if (k === 'km' && s.km.values[3] != null) {
                extra = `, Densitet: ${s.km.values[3].toFixed(2)}`;
            }
            analysesLines.push({ text: `${k.toUpperCase()}: ${s[k].result.toFixed(1)} %${krav}${extra}`, color: status === 'ok' ? [5, 150, 105] : (status === 'avvik' ? [220, 38, 38] : [34, 34, 34]) });
        }
    });
    if (analysesLines.length > 0) {
        y += 10;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(34, 34, 34);
        doc.text('Andre analyser', m, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        analysesLines.forEach(line => {
            doc.setTextColor(...line.color);
            doc.text(line.text, m, y);
            y += 14;
        });
        doc.setTextColor(34, 34, 34);
    }
    /* ===== Kurve m/log scale, small left large right ===== */
    let cx = m, cy = y + 10, cw = 520, ch = 220;
    doc.line(cx, cy, cx, cy + ch);
    doc.line(cx, cy + ch, cx + cw, cy + ch);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(34, 34, 34);
    doc.text('Kornfordelingskurve', cx, cy - 6);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    // Y-akse (0-100)
    for(let i=0;i<=10;i++){
        const v=i*10, yy=cy+ch-(v/100)*ch;
        doc.setTextColor(156, 163, 175);
        doc.text(String(v),cx-18,yy+3);
        doc.setDrawColor(220);
        doc.setLineWidth(0.2);
        doc.line(cx,yy,cx+cw,yy);
    }
    // X-akse (sikter, log scale, small left large right)
    let ALL_PLOTTING_SIEVES = [...new Set(pctResults.map(p => p.sieve))].sort((a,b)=>a-b); // small to large
    if(!ALL_PLOTTING_SIEVES.includes(0.063)) ALL_PLOTTING_SIEVES = [0.063, ...ALL_PLOTTING_SIEVES];
    const min_sieve = Math.min(...ALL_PLOTTING_SIEVES);
    const max_sieve = Math.max(...ALL_PLOTTING_SIEVES);
    const min_log = Math.log10(min_sieve);
    const max_log = Math.log10(max_sieve);
    function xForSieve(sv){
        if (sv <= 0) return null;
        const log_sv = Math.log10(sv);
        return cx + ((log_sv - min_log) / (max_log - min_log)) * cw;
    }
    ALL_PLOTTING_SIEVES.forEach((sv)=>{
        const xx = xForSieve(sv);
        if(xx == null) return;
        doc.setTextColor(0, 0, 0);
        doc.setDrawColor(0);
        doc.setLineWidth(0.2);
        doc.line(xx,cy+ch,xx,cy+ch+3);
        doc.stroke();
        doc.text(String(sv),xx-8,cy+ch+12);
        doc.setDrawColor(220); // Lysegrå for grid, samme som horisontale
        doc.setLineWidth(0.2); // Tynn linje
        doc.line(xx, cy + ch, xx, cy); // Vertikal gridlinje fra bunn til topp
        doc.stroke();
    });
    // FDV-envelop (min/maks pr sikt)
    if(fdv.active){
        doc.setDrawColor(0, 0, 0); // black solid
        doc.setLineWidth(1);
        doc.setLineDash([]); // solid
        let minPts = [], maxPts = [];
        const fdvReq = (fdv.sieveReq||[]).sort((a,b)=>a.sieve-b.sieve); // asc
        fdvReq.forEach(r => {
             const sv = r.sieve;
             const xx = xForSieve(sv);
             if(xx==null) return;
             if(isFinite(r.min)){
                 const yy=cy+ch-((r.min/100)*ch);
                 minPts.push({x:xx, y:yy});
             }
             if(isFinite(r.max)){
                 const yy=cy+ch-((r.max/100)*ch);
                 maxPts.push({x:xx, y:yy});
             }
        });
        // Finstoffkrav ved 0.063
        const xxFinstoff = xForSieve(0.063);
        if (xxFinstoff != null) {
            if(isFinite(fdv.finstoffMin)){
                const yy=cy+ch-((fdv.finstoffMin/100)*ch);
                minPts.push({x:xxFinstoff, y:yy});
            }
            if(isFinite(fdv.finstoffMax)){
                const yy=cy+ch-((fdv.finstoffMax/100)*ch);
                maxPts.push({x:xxFinstoff, y:yy});
            }
        }
        // Sort asc x
        minPts.sort((a,b)=>a.x - b.x);
        maxPts.sort((a,b)=>a.x - b.x);
        // Tegn linjer
        [minPts, maxPts].forEach(pts => {
            if (pts.length < 2) return;
            doc.moveTo(pts[0].x, pts[0].y);
            for(let i=1;i<pts.length;i++){
                doc.lineTo(pts[i].x, pts[i].y);
            }
            doc.stroke();
        });
    }
    // Egen kurve (Rød)
    doc.setDrawColor(220, 38, 38); // Red 600
    doc.setLineWidth(2);
    let dataPoints = pctResults.map(p => ({ sieve: p.sieve, pct: p.pct }));
    const has0063 = dataPoints.some(p => Math.abs(p.sieve - 0.063) < 1e-6);
    if (!has0063) {
         dataPoints.push({ sieve: 0.063, pct: 0 });
    }
    dataPoints.sort((a, b) => a.sieve - b.sieve); // asc
    const sortedDataPoints = dataPoints.map(p => ({
        x: xForSieve(p.sieve),
        y: cy + ch - ((p.pct / 100) * ch)
    })).filter(p => p.x != null);
    if(sortedDataPoints.length > 0){
         doc.moveTo(sortedDataPoints[0].x, sortedDataPoints[0].y);
         for(let i=1;i<sortedDataPoints.length;i++){
             doc.lineTo(sortedDataPoints[i].x, sortedDataPoints[i].y);
         }
         doc.stroke();
    }
    y = cy + ch + 20;
    const pageHeight = doc.internal.pageSize.getHeight();
    const bottomMargin = 20;
    const histAvg = getHistoricalAverages(s.department, s.itemNumber, s.varestatus, null, null);
    const hasReport = (includeStats && histAvg) || s.comment;
    const reasonLines = approval.reason ? approval.reason.split('\n') : [];
    const numReasonLines = reasonLines.length;
    const rightColHeight = 14 * (1 + numReasonLines);
    const leftColHeight = 36;
    const sigBlockHeight = Math.max(leftColHeight, rightColHeight) + 20;
    const hasSpaceAfterGraph = y + sigBlockHeight <= pageHeight - bottomMargin;
    const sigText = `signert av: ${currentUser} – ${todayNO()}`;
    function drawSignature(startY) {
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(34, 34, 34);
        doc.text('Godkjent:', col3, startY);
        const godWidth = doc.getTextWidth('Godkjent: ');
        const statusX = col3 + godWidth;
        if (approval.ok) {
            doc.setTextColor(5, 150, 105);
            doc.text('JA', statusX, startY);
        } else {
            doc.setTextColor(220, 38, 38);
            doc.text('NEI', statusX, startY);
        }
        doc.setTextColor(34, 34, 34);
        let rightFy = startY + 16;
        doc.setFont('helvetica', 'normal');
        reasonLines.forEach(line => {
            doc.text(line, col3, rightFy);
            rightFy += 14;
        });
        let leftFy = startY;
        doc.text('Denne prøven er kjørt i henhold til NS-EN 933-1', m, leftFy);
        leftFy += 18;
        doc.text('sign.', m, leftFy);
        leftFy += 6;
        const lineY = leftFy + 12;
        const sigWidth = doc.getTextWidth(sigText);
        doc.line(m, lineY, m + 6 + sigWidth, lineY)
        doc.text(sigText, m + 6, lineY - 2);
    }
    if (hasReport) {
        if (hasSpaceAfterGraph) {
            drawSignature(pageHeight - bottomMargin - sigBlockHeight);
            doc.addPage();
            y = 48;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(16);
            doc.text('Rapport og kommentar', m, y);
            y += 30;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(13);
            if (includeStats && histAvg) {
                doc.setFont('helvetica', 'bold');
                doc.text('Gjennomsnitt og avvik', m, y);
                y += 20;
                doc.setFont('helvetica', 'normal');
                doc.text('Sikt (mm)', m, y);
                doc.text('% denne', m + 100, y);
                doc.text('Gjennomsnitt hist.', m + 200, y);
                doc.text('Avvik %', m + 320, y);
                y += 10;
                doc.line(m, y, m + 420, y);
                y += 15;
                pctResults.forEach(p => {
                    doc.setTextColor(34, 34, 34);
                    doc.text(labelForSieve(p.sieve), m, y);
                    const status = checkSieveAgainstFDV(p.sieve, p.pct, fdv);
                    doc.setTextColor(status === 'ok' ? 5 : (status === 'avvik' ? 220 : 34), status === 'ok' ? 150 : (status === 'avvik' ? 38 : 34), status === 'ok' ? 105 : (status === 'avvik' ? 38 : 34));
                    doc.text(p.pct.toFixed(1) + ' %', m + 100, y);
                    doc.setTextColor(34, 34, 34);
                    const avg = histAvg.avgs[p.sieve];
                    doc.text(avg != null ? avg.toFixed(1) + ' %' : '-', m + 200, y);
                    const avvik = avg != null ? (p.pct - avg).toFixed(1) : '-';
                    doc.text(avvik, m + 320, y);
                    y += 14;
                });
                y += 20;
                doc.text(`Antall prøver i nåværende år: ${histAvg.countThisYear}`, m, y);
                y += 16;
                doc.text(`Antall avvik i nåværende år: ${histAvg.avvikThisYear}`, m, y); y+=16;
                const avvikPct = histAvg.countThisYear > 0 ? (histAvg.avvikThisYear / histAvg.countThisYear * 100).toFixed(1) : '0.0';
                doc.text(`Avviksprosent i nåværende år: ${avvikPct}%`, m, y); y+=16;
            }
            if (s.comment) {
                y += 10;
                doc.text('Kommentar:', m, y);
                y += 16;
                doc.text(s.comment, m, y);
                y += 16; // Add some space after comment
            }
        } else {
            doc.addPage();
            y = 48;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(16);
            doc.text('Rapport og kommentar', m, y);
            y += 30;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(13);
            if (includeStats && histAvg) {
                doc.setFont('helvetica', 'bold');
                doc.text('Gjennomsnitt og avvik', m, y);
                y += 20;
                doc.setFont('helvetica', 'normal');
                doc.text('Sikt (mm)', m, y);
                doc.text('% denne', m + 100, y);
                doc.text('Gjennomsnitt hist.', m + 200, y);
                doc.text('Avvik %', m + 320, y);
                y += 10;
                doc.line(m, y, m + 420, y);
                y += 15;
                pctResults.forEach(p => {
                    doc.setTextColor(34, 34, 34);
                    doc.text(labelForSieve(p.sieve), m, y);
                    const status = checkSieveAgainstFDV(p.sieve, p.pct, fdv);
                    doc.setTextColor(status === 'ok' ? 5 : (status === 'avvik' ? 220 : 34), status === 'ok' ? 150 : (status === 'avvik' ? 38 : 34), status === 'ok' ? 105 : (status === 'avvik' ? 38 : 34));
                    doc.text(p.pct.toFixed(1) + ' %', m + 100, y);
                    doc.setTextColor(34, 34, 34);
                    const avg = histAvg.avgs[p.sieve];
                    doc.text(avg != null ? avg.toFixed(1) + ' %' : '-', m + 200, y);
                    const avvik = avg != null ? (p.pct - avg).toFixed(1) : '-';
                    doc.text(avvik, m + 320, y);
                    y += 14;
                });
                y += 20;
                doc.text(`Antall prøver i nåværende år: ${histAvg.countThisYear}`, m, y);
                y += 16;
                doc.text(`Antall avvik i nåværende år: ${histAvg.avvikThisYear}`, m, y); y+=16;
                const avvikPct = histAvg.countThisYear > 0 ? (histAvg.avvikThisYear / histAvg.countThisYear * 100).toFixed(1) : '0.0';
                doc.text(`Avviksprosent i nåværende år: ${avvikPct}%`, m, y); y+=16;
            }
            if (s.comment) {
                y += 10;
                doc.text('Kommentar:', m, y);
                y += 16;
                doc.text(s.comment, m, y);
                y += 16; // Add some space after comment
            }
            if (y + sigBlockHeight > pageHeight - bottomMargin) {
                doc.addPage();
                drawSignature(pageHeight - bottomMargin - sigBlockHeight);
            } else {
                drawSignature(pageHeight - bottomMargin - sigBlockHeight);
            }
        }
    } else {
        if (hasSpaceAfterGraph) {
            drawSignature(pageHeight - bottomMargin - sigBlockHeight);
        } else {
            doc.addPage();
            drawSignature(pageHeight - bottomMargin - sigBlockHeight);
        }
    }
    doc.save(`${s.folgenummer}-${s.itemNumber}.pdf`);
}
/* ======= Sorter / Sammenlign ======= */
ui.toggleSortPanel.addEventListener('click', ()=>{
    ui.sortPanel.classList.toggle('hidden');
    renderSampleList(); // toggler checkbox visning
});

function applyFilters(list) {
    // lag en kopi så vi ikke muterer originalen
    let out = Array.isArray(list) ? [...list] : [];
    const dept = currentFilters.dept || '';
    const varestatus = currentFilters.varestatus || '';
    const frac = currentFilters.frac || '';
    const from = currentFilters.from || null;
    const to = currentFilters.to || null;
    const provetaker = currentFilters.provetaker || '';
    const status = currentFilters.status || '';

    if(dept) out = out.filter(s => s.department === dept);
    if(varestatus) out = out.filter(s => s.varestatus === varestatus);
    if(frac) out = out.filter(s => s.itemNumber === frac);
    if(from) out = out.filter(s => new Date(s.dateTaken || s.date) >= from);
    if(to) out = out.filter(s => new Date(s.dateTaken || s.date) <= to);
    if(provetaker) out = out.filter(s => s.provetaker === provetaker);
    if(status === 'underbehandling') out = out.filter(s => !s.ferdig);
    if(status === 'ferdig') out = out.filter(s => s.ferdig);

    return out;
}

ui.applySortBtn.addEventListener('click', ()=>{
    let list = [...samples];
    const dept = ui.sortDept.value;
    const varestatus = ui.sortStatus.value;
    const frac = ui.sortFrac.value;
    const from = ui.sortFrom.value ? new Date(ui.sortFrom.value) : null;
    const to = ui.sortTo.value ? new Date(ui.sortTo.value) : null;
    const provetaker = ui.sortProvetaker.value;
    const status = ui.sortSampleStatus.value;
    if(dept) list = list.filter(s=>s.department===dept);
    if(varestatus) list = list.filter(s=>s.varestatus===varestatus);
    if(frac) list = list.filter(s=>s.itemNumber===frac);
    if(from) list = list.filter(s=> new Date(s.dateTaken || s.date)>=from);
    if(to) list = list.filter(s=> new Date(s.dateTaken || s.date)<=to);
    if(provetaker) list = list.filter(s=>s.provetaker===provetaker);
    if(status === 'underbehandling') list = list.filter(s=>!s.ferdig);
    if(status === 'ferdig') list = list.filter(s=>s.ferdig);
    currentFilters.dept = dept;
    currentFilters.varestatus = varestatus;
    currentFilters.frac = frac;
    currentFilters.from = from;
    currentFilters.to = to;
    currentFilters.provetaker = provetaker;
    currentFilters.status = status;
    renderSampleList(list);
    const year = new Date().getFullYear();
    const filteredThisYear = samples.filter(s => {
        if (dept && s.department !== dept) return false;
        if (varestatus && s.varestatus !== varestatus) return false;
        if (frac && s.itemNumber !== frac) return false;
        const date = new Date(s.dateTaken || s.date);
        return date.getFullYear() === year && (from ? date >= from : true) && (to ? date <= to : true) && s.sieveLog.length > 0;
    });
    const countThisYear = filteredThisYear.length;
    const avvikThisYear = filteredThisYear.filter(s => !checkOverallApproval(s).ok).length;
    const avvikPct = countThisYear > 0 ? (avvikThisYear / countThisYear * 100).toFixed(1) : '0.0';
    document.getElementById('filterStats').innerHTML = `Antall prøver i år: ${countThisYear} | Antall avvik: ${avvikThisYear} | Avviksprosent: ${avvikPct}%`;
});
function refreshSortFractionOptions(){
    const d = ui.sortDept.value;
    ui.sortFrac.innerHTML='<option value="">(alle)</option>';
    if (d && STRUCT.fractions[d]) {
        STRUCT.fractions[d].forEach(fr=>{
            const o=document.createElement('option');
            o.value=fr;
            o.textContent=fr;
            ui.sortFrac.appendChild(o);
        });
    }
}
ui.sortDept.addEventListener('change', refreshSortFractionOptions);
function updateCompareState() {
    const boxes = [...document.querySelectorAll('.cmpbox:not(.hidden)')]; // Kun synlige (filtrerte)
    const checked = boxes.filter(b => b.checked).length;
    const totalVisible = boxes.length;

    ui.compareBtn.disabled = checked < 2;
    ui.compareBtn.textContent = checked > 1 ? `Sammenlign (${checked}) & Rapport` : 'Sammenlign & Rapport';

    // Ny toggle-tekst logikk
    if (checked === totalVisible && totalVisible > 0) {
        ui.selectAllBtn.textContent = 'Fjern alle';
    } else {
        ui.selectAllBtn.textContent = 'Huk av alle';
    }
}
document.addEventListener('change',(e)=>{
    if(e.target.classList.contains('cmpbox')) updateCompareState();
});
ui.compareBtn.addEventListener('click', ()=>{
    const checked = [...document.querySelectorAll('.cmpbox:checked')].map(b=>b.getAttribute('data-id'));
    if(checked.length<2){ alert('Huk av minst 2 prøver.'); return; }
    const list = samples.filter(s=>checked.includes(s.id));
    openCompare(list);
});
ui.compareClose.addEventListener('click', ()=> ui.compareModal.classList.add('hidden'));
ui.saveComparePdfBtn.addEventListener('click', () => {
    const checked = [...document.querySelectorAll('.cmpbox:checked')].map(b=>b.getAttribute('data-id'));
    const list = samples.filter(s=>checked.includes(s.id));
    const dept = list[0].department;
    const frac = list[0].itemNumber;
    const date = todayNO();
    const withoutGraph = ui.withoutGraph.checked;
    const includeStats = document.getElementById('includeYearStatsCompare').checked;
    const withoutMinMax = document.getElementById('minMax').checked; // "uten min maks kurve"
    // NY: Samle valgte FDV-er (kun hvis ikke withoutMinMax)
    let selectedFDVs = [];
    if (!withoutMinMax) {
        selectedFDVs = [...document.querySelectorAll('#fdvSelect .fdv-checkbox:checked')].map(inp => inp.dataset.key);
    }
    if (withoutGraph) {
        generateHorizontalComparePdf(list, dept, frac, date, includeStats);
    } else {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({unit:'pt',format:'a4'});
        const m=36;
        let y=m;
        const imgData = SETTINGS.logoDataURL;
        if (imgData) {
            const tempImg = new Image();
            tempImg.onload = function() {
                const maxLogoHeight = 75;
                const maxLogoWidth = 1000;
                const ratio = tempImg.width / tempImg.height;
                let actualHeight = maxLogoHeight;
                let actualWidth = maxLogoHeight * ratio;
                if (actualWidth > maxLogoWidth) {
                    actualWidth = maxLogoWidth;
                    actualHeight = maxLogoWidth / ratio;
                }
                doc.addImage(imgData, 'PNG', m, y, actualWidth, actualHeight);
                y += actualHeight + 10;
                y = Math.max(y, 80);
                generateCompareReportContent(doc, list, m, y, dept, frac, date, includeStats, selectedFDVs, withoutMinMax);
            };
            tempImg.onerror = function() {
                generateCompareReportContent(doc, list, m, y, dept, frac, date, includeStats, selectedFDVs, withoutMinMax);
            };
            tempImg.src = imgData;
        } else {
            generateCompareReportContent(doc, list, m, y, dept, frac, date, includeStats, selectedFDVs, withoutMinMax);
        }
    }
});
function openCompare(list){
    ui.compareModal.classList.remove('hidden');
    const canvas = ui.compareCanvas;
    const ctx = canvas.getContext('2d');
    // Sett opp en felles liste av sikter (inkludert 0.063) for plotting
    const allSievesSet = new Set();
    list.forEach(s => {
        s.sieves.filter(sv => sv !== PAN).forEach(sv => allSievesSet.add(sv));
    });
    allSievesSet.add(0.063);
    let ALL_PLOTTING_SIEVES = [...allSievesSet].sort((a,b)=>a-b); // small to large for log
    const m=50, cw=canvas.width-m-20, ch=canvas.height-m-40, cx=m, cy=20;
    ctx.clearRect(0,0,canvas.width, canvas.height);
    canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight;
    // Tegn akser
    ctx.strokeStyle='#000'; ctx.lineWidth=1;
    ctx.beginPath();
    ctx.moveTo(cx,cy);
    ctx.lineTo(cx,cy+ch);
    ctx.lineTo(cx+cw,cy+ch);
    ctx.stroke();
    // Grid Y 0..100
    ctx.font='11px sans-serif'; ctx.fillStyle='#334155';
    for(let i=0;i<=10;i++){
        const v=i*10, yy=cy+ch-(v/100)*ch;
        ctx.strokeStyle='#e5e7eb'; ctx.lineWidth=1;
        ctx.beginPath();
        ctx.moveTo(cx,yy);
        ctx.lineTo(cx+cw,yy);
        ctx.stroke();
        ctx.fillText(String(v), cx-24, yy+3);
    }
    // X-ticks (sikter, log scale)
    const min_sieve = Math.min(...ALL_PLOTTING_SIEVES);
    const max_sieve = Math.max(...ALL_PLOTTING_SIEVES);
    const min_log = Math.log10(min_sieve);
    const max_log = Math.log10(max_sieve);
    function xForSieve(sv){
        const log_sv = Math.log10(sv);
        return cx + ((log_sv - min_log) / (max_log - min_log)) * cw;
    }
    ctx.strokeStyle='#000'; ctx.lineWidth=1;
    ALL_PLOTTING_SIEVES.forEach((sv)=>{
        const xx = xForSieve(sv);
        ctx.beginPath();
        ctx.moveTo(xx,cy+ch);
        ctx.lineTo(xx,cy+ch+4);
        ctx.stroke();
        ctx.fillText(String(sv), xx-10, cy+ch+16);
    });
    // FDV-envelop (Min/Maks - black solid)
    list.forEach(s => {
        const fdv = FDV[s.department]?.[s.itemNumber];
        if(!fdv || !fdv.active) return;
        ctx.strokeStyle = '#000000'; // black
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]); // solid
        let minPts = [], maxPts = [];
        const fdvReq = (fdv.sieveReq||[]).sort((a,b)=>a.sieve-b.sieve); // asc
        fdvReq.forEach(r => {
             const sv = r.sieve;
             const xx = xForSieve(sv);
             if(xx==null) return;
             if(isFinite(r.min)){
                 const yy=cy+ch-((r.min/100)*ch);
                 minPts.push({x:xx, y:yy});
             }
             if(isFinite(r.max)){
                 const yy=cy+ch-((r.max/100)*ch);
                 maxPts.push({x:xx, y:yy});
             }
        });
        // Finstoffkrav ved 0.063
        const xxFinstoff = xForSieve(0.063);
        if (xxFinstoff != null) {
            if(isFinite(fdv.finstoffMin)){
                const yy=cy+ch-((fdv.finstoffMin/100)*ch);
                minPts.push({x:xxFinstoff, y:yy});
            }
            if(isFinite(fdv.finstoffMax)){
                const yy=cy+ch-((fdv.finstoffMax/100)*ch);
                maxPts.push({x:xxFinstoff, y:yy});
            }
        }
        // Sort asc x
        minPts.sort((a,b)=>a.x - b.x);
        maxPts.sort((a,b)=>a.x - b.x);
        // Tegn linjer
        [minPts, maxPts].forEach(pts => {
            if (pts.length < 2) return;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for(let i=1;i<pts.length;i++){
                ctx.lineTo(pts[i].x, pts[i].y);
            }
            ctx.stroke();
        });
        const fdvSelect = document.getElementById('fdvSelect');
        fdvSelect.innerHTML = 'Velg FDV-krav å inkludere i grafen:<br>';
        const uniqueFDVs = [...new Set(list.map(s => `${s.department}|${s.itemNumber}`))].map(key => {
            const [dept, frac] = key.split('|');
            return {dept, frac};
        });
        if (uniqueFDVs.length > 1) { // Kun vis hvis flere unike FDV-er
            uniqueFDVs.forEach(({dept, frac}) => {
            const label = document.createElement('label');
            label.className = 'inline-flex items-center gap-2 mr-4';
            label.innerHTML = `
            <input type="checkbox" class="fdv-checkbox" data-key="${dept}|${frac}" checked>
            <span>${dept} ${frac}</span>
            `;
            fdvSelect.appendChild(label);
            });
        } else {
        fdvSelect.innerHTML = ''; // Skjul hvis alle samme FDV
        }
    });
    // Sammenligningstabell
    let tableHTML = '<table class="w-full border-collapse"><thead><tr><th class="border p-1">Sikt (mm)</th>';
    const colors = ['#dc2626','#1d4ed8','#059669','#7c3aed','#ea580c','#0ea5e9']; // Rød er første farge
    list.forEach((s,idx)=>{
        tableHTML += `<th class="border p-1 text-xs" style="color:${colors[idx % colors.length]};">${s.folgenummer}</th>`;
    });
    tableHTML += '</tr></thead><tbody>';
    ALL_PLOTTING_SIEVES.slice().reverse().forEach(sv => { // reverse to large to small for table
        tableHTML += `<tr><td class="border p-1 font-mono">${sv}</td>`;
        list.forEach(s => {
            const pctData = percentPassing(s).find(p => Math.abs(p.sieve - sv) < 1e-6);
            const pct = pctData ? pctData.pct : (sv === 0.063 ? 0 : NaN); // 0% passert ved 0.063 hvis den ikke ble målt
            const fdv = FDV[s.department]?.[s.itemNumber] || {};
            const status = isFinite(pct) ? checkSieveAgainstFDV(sv, pct, fdv) : 'none';
            let color = 'text-slate-800';
            if (status === 'ok') color = 'text-emerald-600 font-semibold';
            if (status === 'avvik') color = 'text-red-600 font-semibold';
            tableHTML += `<td class="border p-1 text-center ${color}">${isFinite(pct) ? pct.toFixed(1) + ' %' : '—'}</td>`;
        });
        tableHTML += `</tr>`;
    });
    tableHTML += '</tbody></table>';
    ui.compareTable.innerHTML = tableHTML;
    // Plott kurver
    ui.compareLegend.innerHTML='';
    list.forEach((s,idx)=>{
        const pctResults = percentPassing(s); // All sieves
        ctx.strokeStyle = colors[idx % colors.length]; // Bruk fargen
        ctx.lineWidth=2;
        ctx.beginPath();
        const dataPoints = pctResults.map(p => ({ sieve: p.sieve, pct: p.pct }));
        const has0063 = dataPoints.some(p => Math.abs(p.sieve - 0.063) < 1e-6);
        if (!has0063) {
             dataPoints.push({ sieve: 0.063, pct: 0 });
        }
        dataPoints.sort((a, b) => a.sieve - b.sieve); // ascending small to large
        const sortedDataPoints = dataPoints.map(p => ({
            x: xForSieve(p.sieve),
            y: cy + ch - ((p.pct / 100) * ch)
        })).filter(p => p.x != null);
        if(sortedDataPoints.length > 0){
             ctx.moveTo(sortedDataPoints[0].x, sortedDataPoints[0].y);
             for(let i=1;i<sortedDataPoints.length;i++){
                 ctx.lineTo(sortedDataPoints[i].x, sortedDataPoints[i].y);
             }
             ctx.stroke();
        }
        // legend
        const approval = checkOverallApproval(s);
        const statusColor = approval.ok ? 'text-emerald-600' : 'text-red-600';
        ui.compareLegend.innerHTML += `<div class="inline-block mr-4"><span style="display:inline-block;width:10px;height:10px;background:${colors[idx%colors.length]};margin-right:6px;"></span>${s.folgenummer} – <span class="${statusColor}">Godkjent: ${approval.ok ? 'JA' : 'NEI'}</span></div>`;
    });
    // Info over grafen
    let infoHTML = '<div class="font-semibold">Avdeling:</div>';
    infoHTML += '<div>' + list.map(s => s.department).join(', ') + '</div>';
    infoHTML += '<div class="font-semibold mt-2">Fraksjon:</div>';
    infoHTML += '<div>' + list.map(s => s.itemNumber).join(', ') + '</div>';
    infoHTML += '<div class="font-semibold mt-2">Dato uttatt:</div>';
    infoHTML += '<div>' + list.map(s => s.dateTaken || '-').join(', ') + '</div>';
    infoHTML += '<div class="font-semibold mt-2">Godkjent:</div>';
    infoHTML += '<div>' + list.map(s => {
        const approval = checkOverallApproval(s);
        return approval.ok ? 'JA' : 'NEI';
    }).join(', ') + '</div>';
    infoHTML += '<div class="font-semibold mt-2">Kommentar:</div>';
    list.forEach((s, idx) => {
        if (s.comment) {
            infoHTML += `<div>Prøve ${idx + 1} (${s.folgenummer}): ${s.comment}</div>`;
        }
    });
    ui.compareInfo.innerHTML = infoHTML;
    // Preload histAvg for å unngå null i PDF
    const allSame = list.every(s => s.department === list[0].department && s.itemNumber === list[0].itemNumber);
    if (allSame) {
        getHistoricalAverages(list[0].department, list[0].itemNumber, currentFilters.varestatus, currentFilters.from, currentFilters.to);
    }
}
/* ======= Andre analyser i sammenligning med graf ======= */
// Oppdater generateCompareReportContent for å inkludere andre analyser som nye rader i tabellen
function generateCompareReportContent(doc, list, m, startY, dept, frac, date, includeStats = false, selectedFDVs = [], withoutMinMax = false) {
    let y = startY;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('SAMMENLIGNINGS-RAPPORT', m, y);
    y += 20;
    if (selectedFDVs.length > 0 && !withoutMinMax) {
        const fdvTexts = selectedFDVs.map(key => {
            const [fdvDept, fdvFrac] = key.split('|');
            return `${fdvDept} - ${fdvFrac}`;
        }).join(', ');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(`Krav fra: ${fdvTexts}`, m, y);
        y += 20;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const allSame = list.every(s => s.department === list[0].department && s.itemNumber === list[0].itemNumber);
    const histDept = currentFilters.dept || (allSame ? list[0].department : null);
    const histFrac = currentFilters.frac || (allSame ? list[0].itemNumber : null);
    const histAvg = (histDept && histFrac) ? getHistoricalAverages(histDept, histFrac, currentFilters.varestatus, currentFilters.from, currentFilters.to) : null;
    const valgtAvg = getAverages(list);
    const overrideFdv = (selectedFDVs.length === 1) ? (() => {
        const [overrideDept, overrideFrac] = selectedFDVs[0].split('|');
        return FDV[overrideDept]?.[overrideFrac];
    })() : null;
    const colWidth = 80;
    const labelWidth = 120;
    const tableWidth = labelWidth + list.length * colWidth;
    doc.setFont('helvetica', 'bold');
    doc.text('', m, y);
    list.forEach((s, idx) => {
        doc.text(s.folgenummer, m + labelWidth + idx * colWidth, y);
    });
    y += 16;
    doc.line(m, y - 8, m + tableWidth, y - 8);
    doc.setFont('helvetica', 'normal');
    doc.text('Følgenummer', m, y);
    list.forEach((s, idx) => {
        doc.text(s.folgenummer, m + labelWidth + idx * colWidth, y);
    });
    y += 16;
    doc.text('Avdeling', m, y);
    list.forEach((s, idx) => {
        doc.text(s.department, m + labelWidth + idx * colWidth, y);
    });
    y += 16;
    doc.text('Fraksjon', m, y);
    list.forEach((s, idx) => {
        doc.text(s.itemNumber, m + labelWidth + idx * colWidth, y);
    });
    y += 16;
    doc.text('Dato uttatt', m, y);
    list.forEach((s, idx) => {
        doc.text(s.dateTaken || '-', m + labelWidth + idx * colWidth, y);
    });
    y += 16;
    doc.text('Godkjent', m, y);
    list.forEach((s, idx) => {
        const approval = checkOverallApproval(s, overrideFdv);
        doc.setTextColor(approval.ok ? 5 : 220, approval.ok ? 150 : 38, approval.ok ? 105 : 38);
        doc.text(approval.ok ? 'JA' : 'NEI', m + labelWidth + idx * colWidth, y);
    });
    doc.setTextColor(34, 34, 34);
    y += 16;
    doc.line(m, y, m + tableWidth, y);
    y += 16;
    doc.setFont('helvetica', 'bold');
    doc.text('Sikteanalyse (% gjennomgang)', m, y);
    y += 20;
    doc.setFont('helvetica', 'normal');
    doc.text('Sikt (mm)', m, y);
    list.forEach((s, idx) => {
        doc.text(s.folgenummer, m + 140 + (idx * 80), y);
    });
    y += 10;
    doc.line(m, y, m + 140 + (list.length * 80), y);
    y += 15;
    let allSievesSet = new Set();
    list.forEach(s => percentPassing(s).forEach(p => allSievesSet.add(p.sieve)));
    allSievesSet.add(0.063);
    const ALL_PLOTTING_SIEVES = [...allSievesSet].sort((a, b) => b - a);
    ALL_PLOTTING_SIEVES.forEach(sv => {
        doc.text(labelForSieve(sv), m, y);
        list.forEach((s, idx) => {
            const pctResults = percentPassing(s);
            const fdv = FDV[s.department]?.[s.itemNumber] || {};
            const p = pctResults.find(res => Math.abs(res.sieve - sv) < 1e-6) || { pct: (sv === 0.063 ? 0 : null) };
            const status = p.pct != null ? checkSieveAgainstFDV(sv, p.pct, fdv) : 'none';
            doc.setTextColor(status === 'ok' ? 5 : (status === 'avvik' ? 220 : 34), status === 'ok' ? 150 : (status === 'avvik' ? 38 : 34), status === 'ok' ? 105 : (status === 'avvik' ? 38 : 34));
            doc.text(p.pct != null ? p.pct.toFixed(1) + ' %' : '-', m + 140 + (idx * 80), y);
        });
        y += 14;
    });
    doc.line(m, y, m + 140 + (list.length * 80), y);
    y += 12;
    const analyses = ['FLIS', 'LA', 'MD', 'KM'];
    analyses.forEach(ana => {
        const lowerAna = ana.toLowerCase();
        const hasData = list.some(s => s.analyses.includes(ana) && isFinite(getAnalysisResult(s, lowerAna)));
        if (hasData) {
            doc.setFont('helvetica', 'bold');
            doc.text(ana, m, y);
            doc.setFont('helvetica', 'normal');
            list.forEach((s, idx) => {
                const res = getAnalysisResult(s, lowerAna);
                const fdv = overrideFdv || (FDV[s.department]?.[s.itemNumber] || {});
                const kravKey = ana === 'FLIS' ? 'flis' : ana;
                const krav = isFinite(fdv[kravKey]) && fdv[kravKey] != null ? fdv[kravKey] : Infinity;
                const status = isFinite(res) ? (res > krav ? 'avvik' : 'ok') : 'none';
                doc.setTextColor(status === 'ok' ? 5 : (status === 'avvik' ? 220 : 34), status === 'ok' ? 150 : (status === 'avvik' ? 38 : 34), status === 'ok' ? 105 : (status === 'avvik' ? 38 : 34));
                doc.text(isFinite(res) ? res.toFixed(1) + ' %' : '-', m + 140 + (idx * 80), y);
            });
            doc.setTextColor(34, 34, 34);
            y += 14;
        }
    });
    doc.setTextColor(34, 34, 34);
    // Split list into batches of up to 5 samples per graph
    const batchSize = 5;
    const batches = [];
    for (let i = 0; i < list.length; i += batchSize) {
        batches.push(list.slice(i, i + batchSize));
    }
    // Draw each batch's graph on its own page
    batches.forEach((batch, batchIdx) => {
        if (batchIdx > 0 || y + 240 > doc.internal.pageSize.getHeight() - m) { // Add page for each new batch or if no space
            doc.addPage();
            y = m;
        }
        let cx = m, cy = y + 10, cw = 520, ch = 220;
        doc.line(cx, cy, cx, cy + ch);
        doc.line(cx, cy + ch, cx + cw, cy + ch);
        doc.setFont('helvetica', 'bold');
        doc.text(`Kornfordelingskurve (% gjennomgang) - Del ${batchIdx + 1}`, cx, cy - 6);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        for (let i = 0; i <= 10; i++) {
            const v = i * 10, yy = cy + ch - (v / 100) * ch;
            doc.setTextColor(156, 163, 175);
            doc.text(String(v), cx - 18, yy + 3);
            doc.setDrawColor(220);
            doc.setLineWidth(0.2);
            doc.line(cx, yy, cx + cw, yy);
        }
        const min_sieve = Math.min(...[...allSievesSet]);
        const max_sieve = Math.max(...[...allSievesSet]);
        const min_log = Math.log10(min_sieve);
        const max_log = Math.log10(max_sieve);
        function xForSieve(sv) {
            if (sv <= 0) return null;
            const log_sv = Math.log10(sv);
            return cx + ((log_sv - min_log) / (max_log - min_log)) * cw;
        }
        [...allSievesSet].forEach(sv => {
            const xx = xForSieve(sv);
            if (xx == null) return;
            doc.setTextColor(0, 0, 0);
            doc.setDrawColor(0);
            doc.setLineWidth(0.2);
            doc.line(xx, cy + ch, xx, cy + ch + 3);
            doc.stroke();
            doc.text(String(sv), xx - 8, cy + ch + 12);
        });
        if (!withoutMinMax) {
            batch.forEach(s => { // Only for samples in this batch
                const key = `${s.department}|${s.itemNumber}`;
                if (selectedFDVs.length > 0 && !selectedFDVs.includes(key)) return;
                const effectiveFdv = overrideFdv || FDV[s.department]?.[s.itemNumber];
                if (!effectiveFdv || !effectiveFdv.active) return;
                doc.setDrawColor(0, 0, 0);
                doc.setLineWidth(1);
                doc.setLineDash([]);
                let minPts = [], maxPts = [];
                const fdvReq = (effectiveFdv.sieveReq || []).sort((a, b) => a.sieve - b.sieve);
                fdvReq.forEach(r => {
                    const sv = r.sieve;
                    const xx = xForSieve(sv);
                    if (xx == null) return;
                    if (isFinite(r.min)) minPts.push({ x: xx, y: cy + ch - ((r.min / 100) * ch) });
                    if (isFinite(r.max)) maxPts.push({ x: xx, y: cy + ch - ((r.max / 100) * ch) });
                });
                const xxFinstoff = xForSieve(0.063);
                if (xxFinstoff != null) {
                    if (isFinite(effectiveFdv.finstoffMin)) minPts.push({ x: xxFinstoff, y: cy + ch - ((effectiveFdv.finstoffMin / 100) * ch) });
                    if (isFinite(effectiveFdv.finstoffMax)) maxPts.push({ x: xxFinstoff, y: cy + ch - ((effectiveFdv.finstoffMax / 100) * ch) });
                }
                minPts.sort((a, b) => a.x - b.x);
                maxPts.sort((a, b) => a.x - b.x);
                [minPts, maxPts].forEach(pts => {
                    if (pts.length < 2) return;
                    doc.moveTo(pts[0].x, pts[0].y);
                    for (let i = 1; i < pts.length; i++) {
                        doc.lineTo(pts[i].x, pts[i].y);
                    }
                    doc.stroke();
                });
            });
        }
        const colors = [[220, 38, 38], [29, 78, 216], [5, 150, 105], [124, 58, 237], [234, 88, 12], [14, 165, 233]];
        batch.forEach((s, idx) => {
            doc.setDrawColor(...colors[idx % colors.length]);
            doc.setLineWidth(2);
            let dataPoints = percentPassing(s).map(p => ({ sieve: p.sieve, pct: p.pct }));
            if (!dataPoints.some(p => Math.abs(p.sieve - 0.063) < 1e-6)) {
                dataPoints.push({ sieve: 0.063, pct: 0 });
            }
            dataPoints.sort((a, b) => a.sieve - b.sieve);
            const sortedDataPoints = dataPoints.map(p => ({
                x: xForSieve(p.sieve),
                y: cy + ch - ((p.pct / 100) * ch)
            })).filter(p => p.x != null);
            if (sortedDataPoints.length > 0) {
                doc.moveTo(sortedDataPoints[0].x, sortedDataPoints[0].y);
                for (let i = 1; i < sortedDataPoints.length; i++) {
                    doc.lineTo(sortedDataPoints[i].x, sortedDataPoints[i].y);
                }
                doc.stroke();
            }
        });
        y = cy + ch + 18; // Update y after each graph
    });
    const pageHeight = doc.internal.pageSize.getHeight();
    const bottomMargin = m;
    const sigBlockHeight = 60;
    let sigY = pageHeight - bottomMargin - sigBlockHeight;
    let fy = y;
    const hasSpaceForSig = fy + sigBlockHeight <= sigY;
    if (hasSpaceForSig) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(34, 34, 34);
        doc.text('Denne prøven er kjørt i henhold til NS-EN 933-1', m, sigY);
        sigY += 18;
        doc.text('sign.', m, sigY);
        sigY += 6;
        const lineY = sigY + 12, lineW = 320;
        doc.line(m, lineY, m + lineW, lineY);
        const sigText = `signert av: ${currentUser} - ${todayNO()}`;
        doc.text(sigText, m + 6, lineY - 2);
    }
    doc.addPage();
    y = 48;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Rapport og kommentar', m, y);
    y += 30;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    if (valgtAvg) {
        doc.setFont('helvetica', 'bold');
        doc.text('Gjennomsnitt på valgte prøver', m, y);
        y += 20;
        doc.setFont('helvetica', 'normal');
        doc.text('Sikt (mm)', m, y);
        doc.text('% gj.sn. valgt', m + 100, y);
        if (histAvg) {
            doc.text('% gj.sn. hist.', m + 200, y);
            doc.text('Avvik %', m + 320, y);
        }
        y += 10;
        doc.line(m, y, m + (histAvg ? 420 : 200), y);
        y += 15;
        ALL_PLOTTING_SIEVES.forEach(sv => {
            doc.text(labelForSieve(sv), m, y);
            const vAvg = valgtAvg[sv];
            doc.text(vAvg != null ? vAvg.toFixed(1) + ' %' : '-', m + 100, y);
            if (histAvg) {
                const hAvg = histAvg.avgs[sv];
                doc.text(hAvg != null ? hAvg.toFixed(1) + ' %' : '-', m + 200, y);
                const avvik = (hAvg != null && vAvg != null) ? (vAvg - hAvg).toFixed(1) : '-';
                doc.text(avvik, m + 320, y);
            }
            y += 14;
        });
        y += 20;
        if (includeStats && histAvg) {
            doc.text(`Antall prøver i nåværende år: ${histAvg.countThisYear}`, m, y); y+=16;
            doc.text(`Antall avvik i nåværende år: ${histAvg.avvikThisYear}`, m, y); y+=16;
            const avvikPct = histAvg.countThisYear > 0 ? (histAvg.avvikThisYear / histAvg.countThisYear * 100).toFixed(1) : '0.0';
            doc.text(`Avviksprosent i nåværende år: ${avvikPct}%`, m, y); y+=16;
        }
    }
    doc.setFont('helvetica', 'bold');
    doc.text('Kommentarer', m, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    list.forEach(s => {
        if (s.comment) {
            doc.text(`${s.folgenummer} - Kommentar: ${s.comment}`, m, y);
            y += 16;
            doc.line(m, y, m + 500, y);
            y += 10;
        }
    });
    if (!hasSpaceForSig) {
        sigY = pageHeight - bottomMargin - sigBlockHeight;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(34, 34, 34);
        doc.text('Denne prøven er kjørt i henhold til NS-EN 933-1', m, sigY);
        sigY += 18;
        doc.text('sign.', m, sigY);
        sigY += 6;
        const lineY = sigY + 12, lineW = 320;
        doc.line(m, lineY, m + lineW, lineY);
        const sigText = `signert av: ${currentUser} - ${todayNO()}`;
        doc.text(sigText, m + 6, lineY - 2);
    }
    doc.save(`sammenligning - ${dept} - ${frac} - ${date}.pdf`);
}
function generateHorizontalComparePdf(list, dept, frac, date, includeStats = false) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({orientation: 'landscape', unit: 'pt', format: 'a4'});
    const m = 36;
    let y = m;
    const imgData = SETTINGS.logoDataURL;
    if (imgData) {
        const tempImg = new Image();
        tempImg.onload = function() {
            const maxLogoHeight = 50;
            const maxLogoWidth = 150;
            const ratio = tempImg.width / tempImg.height;
            let actualHeight = maxLogoHeight;
            let actualWidth = maxLogoHeight * ratio;
            if (actualWidth > maxLogoWidth) {
                actualWidth = maxLogoWidth;
                actualHeight = maxLogoWidth / ratio;
            }
            doc.addImage(imgData, 'PNG', m, y, actualWidth, actualHeight);
            y += actualHeight + 10;
            y = Math.max(y, 80);
            generateHorizontalContent(doc, list, m, y, dept, frac, date, includeStats);
        };
        tempImg.onerror = function() {
            generateHorizontalContent(doc, list, m, y, dept, frac, date, includeStats);
        };
        tempImg.src = imgData;
    } else {
        generateHorizontalContent(doc, list, m, y, dept, frac, date, includeStats);
    }
}



function generateHorizontalContent(doc, list, m, startY, dept, frac, date, includeStats = false) {
    let y = startY;
    let fontSize = 9;
    const pageWidth = doc.internal.pageSize.getWidth() - 2 * m;
    const rowHeight = fontSize + 4;
    const minFontSize = 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('SAMMENLIGNINGS-RAPPORT', m, y);
    y += 20;
    doc.setFontSize(fontSize);
    doc.setFont('helvetica', 'normal');
    const allSievesSet = new Set();
    list.forEach(s => percentPassing(s).forEach(p => allSievesSet.add(p.sieve)));
    allSievesSet.add(0.063);
    const sieves = [...allSievesSet].sort((a, b) => b - a);
    const colWidths = {
        fn: 40,
        avd: 30,
        fr: 40,
        dato: 50,
        godkjent: 50
    };
    const sieveColWidth = Math.max(30, (pageWidth - (colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato + colWidths.godkjent)) / sieves.length);
    let totalWidth = colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato + colWidths.godkjent + (sieves.length * sieveColWidth);
    while (totalWidth > pageWidth && fontSize > minFontSize) {
        fontSize -= 0.5;
        doc.setFontSize(fontSize);
        totalWidth = colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato + colWidths.godkjent + (sieves.length * sieveColWidth * (fontSize / 9));
    }
    if (totalWidth > pageWidth) {
        alert('For mange sikter – kan ikke passe på siden. Reduser valg.');
        return;
    }
    // Tegn første tabell: Sikteanalyse
    doc.setFillColor(240, 240, 240);
    doc.rect(m, y - rowHeight + 4, totalWidth, rowHeight, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(34, 34, 34);
    let x = m;
    doc.text('FN.', x, y);
    x += colWidths.fn;
    doc.text('Avd.', x, y);
    x += colWidths.avd;
    doc.text('Fr.', x, y);
    x += colWidths.fr;
    doc.text('Dato', x, y);
    x += colWidths.dato;
    sieves.forEach(sv => {
        doc.text(labelForSieve(sv), x, y);
        x += sieveColWidth;
    });
    doc.text('Godkjent', x, y);
    y += rowHeight;
    doc.setDrawColor(200);
    doc.setLineWidth(0.5);
    doc.line(m, y, m + totalWidth, y);
    doc.setFont('helvetica', 'normal');
    list.forEach(s => {
        if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
            doc.addPage();
            y = m + 20;
        }
        x = m;
        doc.text(s.folgenummer, x, y);
        x += colWidths.fn;
        const abbrevAvd = s.department ? s.department.substring(0, 3) : '-';
        doc.text(abbrevAvd, x, y);
        x += colWidths.avd;
        doc.text(s.itemNumber || '-', x, y);
        x += colWidths.fr;
        doc.text(s.dateTaken || '-', x, y);
        x += colWidths.dato;
        const pctResults = percentPassing(s);
        sieves.forEach(sv => {
            const p = pctResults.find(res => Math.abs(res.sieve - sv) < 1e-6) || { pct: (sv === 0.063 ? 0 : null) };
            const fdv = FDV[s.department]?.[s.itemNumber] || {};
            const status = p.pct != null ? checkSieveAgainstFDV(sv, p.pct, fdv) : 'none';
            doc.setTextColor(status === 'ok' ? 5 : (status === 'avvik' ? 220 : 34), status === 'ok' ? 150 : (status === 'avvik' ? 38 : 34), status === 'ok' ? 105 : (status === 'avvik' ? 38 : 34));
            doc.text(p.pct != null ? p.pct.toFixed(1) + '%' : '-', x, y);
            x += sieveColWidth;
        });
        doc.setTextColor(34, 34, 34);
        const approval = checkOverallApproval(s);
        doc.setTextColor(approval.ok ? 5 : 220, approval.ok ? 150 : 38, approval.ok ? 105 : 38);
        doc.text(approval.ok ? 'JA' : 'NEI', x, y);
        y += rowHeight;
        doc.setDrawColor(200);
        doc.line(m, y, m + totalWidth, y);
    });
    doc.setFont('helvetica', 'bold');
    const valgtAvg = getAverages(list);
    const allSame = list.every(s => s.department === dept && s.itemNumber === frac);
    const histDept = currentFilters.dept || (allSame ? dept : null);
    const histFrac = currentFilters.frac || (allSame ? frac : null);
    const histAvg = (histDept && histFrac) ? getHistoricalAverages(histDept, histFrac, currentFilters.varestatus, currentFilters.from, currentFilters.to) : null;
    if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
        doc.addPage();
        y = m + 20;
    }
    x = m;
    doc.text('Gjennomsnitt', x, y);
    x += colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato;
    sieves.forEach(sv => {
        const avg = valgtAvg[sv];
        doc.setTextColor(34, 34, 34);
        doc.text(avg != null ? avg.toFixed(1) + '%' : '-', x, y);
        x += sieveColWidth;
    });
    y += rowHeight;
    doc.line(m, y, m + totalWidth, y);
    if (histAvg) {
        if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
            doc.addPage();
            y = m + 20;
        }
        x = m;
        doc.text('Gj.sn. hist.', x, y);
        x += colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato;
        sieves.forEach(sv => {
            const hAvg = histAvg.avgs[sv];
            doc.text(hAvg != null ? hAvg.toFixed(1) + '%' : '-', x, y);
            x += sieveColWidth;
        });
        y += rowHeight;
        doc.line(m, y, m + totalWidth, y);
        if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
            doc.addPage();
            y = m + 20;
        }
        x = m;
        doc.text('Avvik %', x, y);
        x += colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato;
        sieves.forEach(sv => {
            const v = valgtAvg[sv], h = histAvg.avgs[sv];
            const av = (v != null && h != null) ? (v - h).toFixed(1) : '-';
            doc.text(av, x, y);
            x += sieveColWidth;
        });
        y += rowHeight;
        doc.line(m, y, m + totalWidth, y);
    }
    // Sjekk om det finnes data for analyser
    const analyses = ['flis', 'la', 'md', 'km'];
    const filteredList = list.filter(s => analyses.some(ana => {
        let res;
        if (ana === 'flis') res = flisPercent(s);
        else res = getAnalysisResult(s, ana);
        return isFinite(res);
    }));
    if (filteredList.length > 0) {
        // Sjekk plass for andre tabell
        const estAnalysisTableHeight = (filteredList.length + 4) * rowHeight + 40; // header + prøver + 3 avgs + margins
        if (y + estAnalysisTableHeight > doc.internal.pageSize.getHeight() - m) {
            doc.addPage();
            y = m + 20;
        } else {
            y += 20; // Mellomrom hvis samme side
        }
        // Tegn andre tabell for analyser (FLIS, LA, MD, KM)
        const analysisLabels = {flis: 'FLIS', la: 'LA', md: 'MD', km: 'KM'};
        const analysisColWidth = Math.max(50, (pageWidth - (colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato + colWidths.godkjent)) / analyses.length);
        let analysisTotalWidth = colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato + colWidths.godkjent + (analyses.length * analysisColWidth);
        doc.setFillColor(240, 240, 240);
        doc.rect(m, y - rowHeight + 4, analysisTotalWidth, rowHeight, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(34, 34, 34);
        x = m;
        doc.text('FN.', x, y);
        x += colWidths.fn;
        doc.text('Avd.', x, y);
        x += colWidths.avd;
        doc.text('Fr.', x, y);
        x += colWidths.fr;
        doc.text('Dato', x, y);
        x += colWidths.dato;
        const allSameFdv = allSame && FDV[dept] && FDV[dept][frac];
        analyses.forEach(ana => {
            let label = analysisLabels[ana];
            if (allSameFdv) {
                const kravKey = ana === 'flis' ? 'flis' : ana.toUpperCase();
                const krav = FDV[dept][frac][kravKey];
                if (isFinite(krav)) {
                    label += ` (<=${krav})`;
                }
            }
            doc.text(label, x, y);
            x += analysisColWidth;
        });
        doc.text('Godkjent', x, y);
        y += rowHeight;
        doc.setDrawColor(200);
        doc.setLineWidth(0.5);
        doc.line(m, y, m + analysisTotalWidth, y);
        doc.setFont('helvetica', 'normal');
        filteredList.forEach(s => {
            if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
                doc.addPage();
                y = m + 20;
            }
            x = m;
            doc.text(s.folgenummer, x, y);
            x += colWidths.fn;
            const abbrevAvd = s.department ? s.department.substring(0, 3) : '-';
            doc.text(abbrevAvd, x, y);
            x += colWidths.avd;
            doc.text(s.itemNumber || '-', x, y);
            x += colWidths.fr;
            doc.text(s.dateTaken || '-', x, y);
            x += colWidths.dato;
            analyses.forEach(ana => {
                let res;
                if (ana === 'flis') res = flisPercent(s);
                else res = getAnalysisResult(s, ana);
                const fdv = FDV[s.department]?.[s.itemNumber] || {};
                const kravKey = ana === 'flis' ? 'flis' : ana.toUpperCase();
                const krav = isFinite(fdv[kravKey]) && fdv[kravKey] != null ? fdv[kravKey] : Infinity;
                const status = isFinite(res) ? (res > krav ? 'avvik' : 'ok') : 'none';
                doc.setTextColor(status === 'ok' ? 5 : (status === 'avvik' ? 220 : 34), status === 'ok' ? 150 : (status === 'avvik' ? 38 : 34), status === 'ok' ? 105 : (status === 'avvik' ? 38 : 34));
                doc.text(isFinite(res) ? res.toFixed(1) + '%' : '-', x, y);
                x += analysisColWidth;
            });
            doc.setTextColor(34, 34, 34);
            const analysesOk = checkAnalysesApproval(s);
            doc.setTextColor(analysesOk ? 5 : 220, analysesOk ? 150 : 38, analysesOk ? 105 : 38);
            doc.text(analysesOk ? 'JA' : 'NEI', x, y);
            y += rowHeight;
            doc.setDrawColor(200);
            doc.line(m, y, m + analysisTotalWidth, y);
        });
        // Gjennomsnitt for andre tabell
        if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
            doc.addPage();
            y = m + 20;
        }
        x = m;
        doc.text('Gjennomsnitt', x, y);
        x += colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato;
        analyses.forEach(ana => {
            const avg = valgtAvg[ana];
            doc.setTextColor(34, 34, 34);
            doc.text(avg != null ? avg.toFixed(1) + '%' : '-', x, y);
            x += analysisColWidth;
        });
        y += rowHeight;
        doc.line(m, y, m + analysisTotalWidth, y);
        if (histAvg) {
            if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
                doc.addPage();
                y = m + 20;
            }
            x = m;
            doc.text('Gj.sn. hist.', x, y);
            x += colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato;
            analyses.forEach(ana => {
                const hAvg = histAvg.avgs[ana];
                doc.text(hAvg != null ? hAvg.toFixed(1) + '%' : '-', x, y);
                x += analysisColWidth;
            });
            y += rowHeight;
            doc.line(m, y, m + analysisTotalWidth, y);
            if (y + rowHeight > doc.internal.pageSize.getHeight() - m) {
                doc.addPage();
                y = m + 20;
            }
            x = m;
            doc.text('Avvik %', x, y);
            x += colWidths.fn + colWidths.avd + colWidths.fr + colWidths.dato;
            analyses.forEach(ana => {
                const v = valgtAvg[ana], h = histAvg.avgs[ana];
                const av = (v != null && h != null) ? (v - h).toFixed(1) : '-';
                doc.text(av, x, y);
                x += analysisColWidth;
            });
            y += rowHeight;
            doc.line(m, y, m + analysisTotalWidth, y);
        }
    }
    // Signatur etter tabellene
    const pageHeight = doc.internal.pageSize.getHeight();
    const bottomMargin = m;
    const sigBlockHeight = 60;
    let sigY = pageHeight - bottomMargin - sigBlockHeight;
    if (y + sigBlockHeight > sigY) {
        doc.addPage();
        sigY = pageHeight - bottomMargin - sigBlockHeight;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(34, 34, 34);
    doc.text('Denne prøven er kjørt i henhold til NS-EN 933-1', m, sigY);
    sigY += 18;
    doc.text('sign.', m, sigY);
    sigY += 6;
    const lineY = sigY + 12, lineW = 320;
    doc.line(m, lineY, m + lineW, lineY);
    const sigText = `signert av: ${currentUser} - ${todayNO()}`;
    doc.text(sigText, m + 6, lineY - 2);
    const numOk = list.filter(s => checkOverallApproval(s).ok).length;
    const avvikPct = (numOk / list.length * 100).toFixed(1);
    doc.addPage();
    y = 48;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Rapport og kommentar', m, y);
    y += 30;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.text(`Avviksprosent: ${100 - avvikPct}%`, m, y);
    y += 20;
    if (includeStats && histAvg) {
        doc.setFont('helvetica', 'bold');
        doc.text('Gjennomsnitt på valgte prøver', m, y);
        y += 20;
        doc.setFont('helvetica', 'normal');
        doc.text('Sikt (mm)', m, y);
        doc.text('% gj.sn. valgt', m + 100, y);
        doc.text('% gj.sn. hist.', m + 200, y);
        doc.text('Avvik %', m + 320, y);
        y += 10;
        doc.line(m, y, m + 420, y);
        y += 15;
        sieves.forEach(sv => {
            doc.text(labelForSieve(sv), m, y);
            const vAvg = valgtAvg[sv];
            doc.text(vAvg != null ? vAvg.toFixed(1) + ' %' : '-', m + 100, y);
            const hAvg = histAvg.avgs[sv];
            doc.text(hAvg != null ? hAvg.toFixed(1) + ' %' : '-', m + 200, y);
            const avvik = (hAvg != null && vAvg != null) ? (vAvg - hAvg).toFixed(1) : '-';
            doc.text(avvik, m + 320, y);
            y += 14;
        });
        y += 20;
        doc.text(`Antall prøver i nåværende år: ${histAvg.countThisYear}`, m, y); y+=16;
        doc.text(`Antall avvik i nåværende år: ${histAvg.avvikThisYear}`, m, y); y+=16;
        const avvikPctYear = histAvg.countThisYear > 0 ? (histAvg.avvikThisYear / histAvg.countThisYear * 100).toFixed(1) : '0.0';
        doc.text(`Avviksprosent i nåværende år: ${avvikPctYear}%`, m, y); y+=16;
    }
    doc.setFont('helvetica', 'bold');
    doc.text('Kommentarer', m, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    list.forEach(s => {
        if (s.comment) {
            doc.text(`${s.folgenummer} - Kommentar: ${s.comment}`, m, y);
            y += 16;
            doc.line(m, y, m + 500, y);
            y += 10;
        }
    });
    doc.save(`sammenligning - ${dept} - ${frac} - ${date}.pdf`);
}
function checkAnalysesApproval(s) {
  const analyses = ['la', 'md', 'km', 'flis'];
  return analyses.every(type => {
    let result;
    if (type === 'flis') result = flisPercent(s);
    else result = s[type]?.result ?? calculateAnalysisResult(s, type);
    if (!isFinite(result)) return true; // No data: assume ok
    const fdv = FDV[s.department]?.[s.itemNumber] || {};
    const kravKey = type === 'flis' ? 'flis' : type.toUpperCase();
    const krav = fdv[kravKey] ?? Infinity;
    return result <= krav;
  });
}

function getAverages(list) {
    const allSieves = new Set();
    list.forEach(s => percentPassing(s).forEach(p => allSieves.add(p.sieve)));
    let avgs = {};

    // Beregn gjennomsnitt for sikter (som før)
    allSieves.forEach(sv => {
        let sum = 0, count = 0;
        list.forEach(s => {
            let p = percentPassing(s).find(res => Math.abs(res.sieve - sv) < 1e-6);
            if (p) { sum += p.pct; count++; }
        });
        avgs[sv] = count > 0 ? sum / count : null;
    });

    // NY: Beregn gjennomsnitt for FLIS, LA, MD, KM
    ['flis', 'la', 'md', 'km'].forEach(ana => {
        let sum = 0, count = 0;
        list.forEach(s => {
            let res;
            if (ana === 'flis') res = flisPercent(s);
            else res = getAnalysisResult(s, ana);
            if (isFinite(res)) { sum += res; count++; }
        });
        avgs[ana] = count > 0 ? sum / count : null;
    });

    return avgs;
}
function getHistoricalAverages(dept, frac, varestatus = '', from = null, to = null, limit = 40) {
    const year = new Date().getFullYear();
    let hist = samples.filter(s => s.department === dept && s.itemNumber === frac && (varestatus ? s.varestatus === varestatus : true) && (from ? new Date(s.dateTaken || s.date) >= from : true) && (to ? new Date(s.dateTaken || s.date) <= to : true) && s.sieveLog.length > 0).sort((a,b) => new Date(b.dateTaken || b.date) - new Date(a.dateTaken || a.date)).slice(0, limit);
    if (hist.length === 0) return {avgs: {}, countThisYear: 0, avvikThisYear: 0}; // Return tom for å unngå null-krasj

    const allSieves = new Set();
    hist.forEach(s => percentPassing(s).forEach(p => allSieves.add(p.sieve)));
    let avgs = {};

    // Beregn gjennomsnitt for sikter (som før)
    allSieves.forEach(sv => {
        let sum = 0, count = 0;
        hist.forEach(s => {
            let p = percentPassing(s).find(res => Math.abs(res.sieve - sv) < 1e-6);
            if (p) { sum += p.pct; count++; }
        });
        avgs[sv] = count > 0 ? sum / count : null;
    });

    // NY: Beregn gjennomsnitt for FLIS, LA, MD, KM
    ['flis', 'la', 'md', 'km'].forEach(ana => {
        let sum = 0, count = 0;
        hist.forEach(s => {
            let res;
            if (ana === 'flis') res = flisPercent(s);
            else res = getAnalysisResult(s, ana);
            if (isFinite(res)) { sum += res; count++; }
        });
        avgs[ana] = count > 0 ? sum / count : null;
    });

    const thisYearSamples = samples.filter(s => s.department === dept && s.itemNumber === frac && new Date(s.dateTaken || s.date).getFullYear() === year && (varestatus ? s.varestatus === varestatus : true) && (from ? new Date(s.dateTaken || s.date) >= from : true) && (to ? new Date(s.dateTaken || s.date) <= to : true) && s.sieveLog.length > 0);
    const countThisYear = thisYearSamples.length;
    const avvikThisYear = thisYearSamples.filter(s => !checkOverallApproval(s).ok).length;
    return {avgs, countThisYear, avvikThisYear};
}
/* ======= Admin open/lock ======= */
ui.adminOpenBtn.addEventListener('click', ()=> ui.adminBackdrop.classList.remove('hidden'));
ui.adminCloseBtn.addEventListener('click', ()=> ui.adminBackdrop.classList.add('hidden'));
const ADMIN_PASS="adminlab123";
ui.adminUnlockBtn.addEventListener('click', ()=>{
    if(ui.adminPass.value===ADMIN_PASS){
        ui.adminErr.classList.add('hidden');
        ui.adminLogin.classList.add('hidden');
        ui.adminApp.classList.remove('hidden');
        ui.adminStatus.textContent='Åpen';
        refreshAdminViews();
    }else ui.adminErr.classList.remove('hidden');
});
ui.adminTabs.forEach(btn=>{
    btn.addEventListener('click', ()=>{
        const tab=btn.dataset.tab;
        document.querySelectorAll('#adminApp > section').forEach(s=>s.classList.add('hidden'));
        document.getElementById(tab).classList.remove('hidden');
        if(tab === 'tab-provetakere') renderProvetakereList();
    });
});
/* ======= Admin: Struktur ======= */
function refreshStructSelectors(){
    // Struktur-tab
    ui.structDeptSel.innerHTML='';
    STRUCT.departments.forEach(d=>{
        const o=document.createElement('option');
        o.value=d;
        o.textContent=d;
        ui.structDeptSel.appendChild(o);
    });
    renderDeptList();
    renderFracList();
    // Opprett/Sort
    refreshDeptSelects();
    // FDV filter
    ui.fdvDeptFilter.innerHTML='';
    STRUCT.departments.forEach(d=>{
        const o=document.createElement('option');
        o.value=d;
        o.textContent=d;
        ui.fdvDeptFilter.appendChild(o);
    });
    renderFDVList();
}
function renderDeptList(){
    ui.deptList.innerHTML='';
    STRUCT.departments.filter(d => d !== 'Ekstern').forEach(d=>{ // Ikke la bruker slette Ekstern
        const li=document.createElement('li');
        li.className='flex items-center justify-between border rounded px-3 py-2';
        li.innerHTML=`<span>${d}</span><button class="text-red-600 text-sm">Slett</button>`;
        li.querySelector('button').addEventListener('click', ()=>{
            if(!confirm(`Slette avdeling "${d}"?`)) return;
            delete FDV[d];
            delete STRUCT.fractions[d];
            STRUCT.departments=STRUCT.departments.filter(x=>x!==d);
            saveJSON(STORE_FDV, FDV);
            saveJSON(STORE_STRUCT, STRUCT);
            refreshStructSelectors();
        });
        ui.deptList.appendChild(li);
    });
}
function renderFracList(){
    ui.fracList.innerHTML='';
    const d=ui.structDeptSel.value;
    const list=STRUCT.fractions[d]||[];
    if (d === 'Ekstern') {
         ui.fracList.innerHTML = '<li class="text-sm text-slate-500 p-2">Fraksjoner for "Ekstern" skrives inn per prøve. Ingen FDV-krav for Ekstern.</li>';
         ui.fracName.disabled = true;
         ui.addFracBtn.disabled = true;
         return;
    }
    ui.fracName.disabled = false;
    ui.addFracBtn.disabled = false;
    list.forEach(fr=>{
        const li=document.createElement('li');
        li.className='flex items-center justify-between border rounded px-3 py-2';
        const hasFDV = !!(FDV[d] && FDV[d][fr] && FDV[d][fr].active);
        li.innerHTML=`<span>${fr} ${hasFDV?'<span class="text-xs text-green-700 ml-1">(FDV aktiv)</span>':'<span class="text-xs text-amber-600 ml-1">(inaktiv FDV)</span>'}</span> <button class="text-red-600 text-sm">Slett</button>`;
        li.querySelector('button').addEventListener('click', ()=>{
            if(!confirm(`Slette fraksjon "${fr}" i ${d}?`)) return;
            if(FDV[d]) delete FDV[d][fr];
            STRUCT.fractions[d]=list.filter(x=>x!==fr);
            saveJSON(STORE_FDV, FDV);
            saveJSON(STORE_STRUCT, STRUCT);
            renderFracList();
            renderFDVList();
            refreshDeptSelects();
        });
        ui.fracList.appendChild(li);
    });
}
ui.addDeptBtn.addEventListener('click', ()=>{
    const name=ui.deptName.value.trim();
    if(!name || name === 'Ekstern') { alert('Ugyldig avdelingsnavn.'); return; }
    if(!STRUCT.departments.includes(name)) STRUCT.departments.push(name);
    if(!STRUCT.fractions[name]) STRUCT.fractions[name]=[];
    ui.deptName.value='';
    saveJSON(STORE_STRUCT, STRUCT);
    refreshStructSelectors();
});
ui.structDeptSel.addEventListener('change', renderFracList);
ui.addFracBtn.addEventListener('click', ()=>{
    const d=ui.structDeptSel.value;
    const fr=ui.fracName.value.trim();
    if(!d || !fr || d === 'Ekstern') return;
    const list=STRUCT.fractions[d]||[];
    if(!list.includes(fr)) list.push(fr);
    STRUCT.fractions[d]=list;
    ui.fracName.value='';
    // init FDV record if not present
    if(!FDV[d]) FDV[d]={};
    if(!FDV[d][fr]) FDV[d][fr]={ active:false, sieveReq:[] };
    saveJSON(STORE_STRUCT, STRUCT);
    saveJSON(STORE_FDV, FDV);
    renderFracList();
    renderFDVList();
    refreshDeptSelects();
});
/* ======= Admin: FDV-liste + editor ======= */
ui.fdvDeptFilter.addEventListener('change', renderFDVList);
ui.fdvDeptFilter.addEventListener('change', renderFDVList);
let fdvCurrent = null; // {dept, frac}
function renderFDVList(){
    const d = ui.fdvDeptFilter.value || STRUCT.departments.filter(d => d !== 'Ekstern')[0];
    ui.fdvDeptFilter.value = d || '';
    ui.fdvList.innerHTML='';
    if(!d) return;
    if (d === 'Ekstern') {
        ui.fdvList.innerHTML = '<div class="text-sm text-slate-500 p-2">Ingen FDV-krav for Ekstern.</div>';
        return;
    }
    (STRUCT.fractions[d]||[]).forEach(fr=>{
        const rec = FDV[d]?.[fr];
        const active = !!(rec && rec.active);
        const row = document.createElement('div');
        row.className='row flex items-center justify-between p-2 rounded';
        row.innerHTML = `
            <div class="cursor-pointer" data-open="${fr}">
                <div class="font-medium">${fr} ${active?'<span class="text-xs text-green-700 ml-1">(aktiv)</span>':'<span class="text-xs text-amber-600 ml-1">(inaktiv FDV)</span>'}</div>
            </div>
            <div class="dropdown">
                <button class="px-2 py-1 rounded hover:bg-slate-100">⋯</button>
                <div class="dropdown-content right-0">
                    <button data-edit="${fr}">Rediger</button>
                    <button data-del="${fr}" class="text-red-600">Slett FDV</button>
                </div>
            </div>
        `;
        row.querySelector('[data-open]').addEventListener('click',()=>openFDVEditor(d, fr, false));
        const ddBtn=row.querySelector('.dropdown > button');
        const dd=row.querySelector('.dropdown-content');
        ddBtn.addEventListener('click',(e)=>{
            e.stopPropagation();
            document.querySelectorAll('.dropdown-content').forEach(el=>el.classList.remove('show'));
            dd.classList.add('show');
        });
        dd.querySelector(`[data-edit="${fr}"]`).addEventListener('click',()=>{
            dd.classList.remove('show');
            openFDVEditor(d, fr, true);
        });
        dd.querySelector(`[data-del="${fr}"]`).addEventListener('click',()=>{
            dd.classList.remove('show');
            if(!FDV[d]||!FDV[d][fr]){ alert('Ingen FDV å slette.'); return; }
            if(confirm(`Slette FDV for ${d} / ${fr}?`)){
                delete FDV[d][fr];
                saveJSON(STORE_FDV, FDV);
                renderFDVList();
            }
        });
        ui.fdvList.appendChild(row);
    });
}
function openFDVEditor(dept, frac, editable){
    fdvCurrent = {dept, frac};
    ui.fdvEditorTitle.textContent = `${dept} / ${frac}`;
    ui.fdvEditor.classList.remove('hidden');
    const rec = (FDV[dept] && FDV[dept][frac]) ? FDV[dept][frac] : {active:false, sieveReq:[]};
    // Deep copy sieveReq for editing
    const currentSieveReq = JSON.parse(JSON.stringify(rec.sieveReq || []));
    ui.fdvInactiveNote.classList.toggle('hidden', !!rec.active);
    // fill fields
    ui.fdvGradering.value = rec.gradering || '';
    ui.fdvFinstoffMin.value = rec.finstoffMin ?? '';
    ui.fdvFinstoffMax.value = rec.finstoffMax ?? '';
    ui.fdvFlis.value = rec.flis ?? '';
    ui.fdvLA.value = rec.LA ?? '';
    ui.fdvMD.value = rec.MD ?? '';
    ui.fdvKM.value = rec.KM ?? '';
    // if empty sieveReq → auto-populate from fraksjon d-D
    if(!currentSieveReq || !currentSieveReq.length){
        const parts = frac.replace(',','.').split(/[-/]/).map(x=>parseFloat(x));
        if(parts.length===2){
            const d=parts[0], D=parts[1];
            const auto = [2*D,1.4*D,D,d,d/2,0.063].map(v=>closestSieve(v));
            currentSieveReq.push(...[...new Set(auto)].filter(v=>!isNaN(v)).sort((a,b)=>b-a).map(sv=>({sieve:sv, min:null, max:null})));
        }else{
            currentSieveReq.push(...[...ALL_SIEVES].map(sv=>({sieve:sv, min:null, max:null})));
        }
    }
    drawFDVSieveTable(currentSieveReq);
    ui.fdvSaveBtn.classList.remove('hidden');
    // Store current rec (with fresh sieveReq structure) in memory
    if(!FDV[dept]) FDV[dept]={};
    FDV[dept][frac] = { ...rec, sieveReq: currentSieveReq };
}
function drawFDVSieveTable(list){
    ui.fdvSieveTable.innerHTML='';
    // Remove PAN from FDV table (only relevant for 0.063 finstoff)
    const displayList = list.filter(r => r.sieve !== PAN);
    displayList.forEach((row, idx)=>{
        const wrap=document.createElement('div');
        wrap.className='flex items-center justify-between gap-2 border rounded px-2 py-2';
        wrap.innerHTML = `
            <div class="flex items-center gap-2">
                <div class="w-18 font-mono">${row.sieve} mm</div>
                <input type="number" step="0.1" class="minv border rounded px-2 py-1 w-24" placeholder="Min" value="${row.min ?? ''}">
                <input type="number" step="0.1" class="maxv border rounded px-2 py-1 w-24" placeholder="Maks" value="${row.max ?? ''}">
            </div>
            <div class="dropdown">
                <button class="px-2 py-1 rounded hover:bg-slate-100">⋯</button>
                <div class="dropdown-content right-0">
                    <button data-del="${idx}">Fjern</button>
                </div>
            </div>
        `;
        // change handlers
        const [minInp, maxInp] = wrap.querySelectorAll('input');
        minInp.addEventListener('input', ()=>{
            row.min = minInp.value===''? null : parseFloat(minInp.value);
        });
        maxInp.addEventListener('input', ()=>{
            row.max = maxInp.value===''? null : parseFloat(maxInp.value);
        });
        // menu
        const btn=wrap.querySelector('.dropdown > button');
        const dd=wrap.querySelector('.dropdown-content');
        btn.addEventListener('click',(e)=>{
            e.stopPropagation();
            document.querySelectorAll('.dropdown-content').forEach(el=>el.classList.remove('show'));
            dd.classList.add('show');
        });
        dd.querySelector(`[data-del="${idx}"]`).addEventListener('click',()=>{
            // Fjern fra den opprinnelige listen
            const originalIndex = list.indexOf(row);
            if (originalIndex > -1) {
                 list.splice(originalIndex,1);
            }
            drawFDVSieveTable(list); // Redraw
        });
        ui.fdvSieveTable.appendChild(wrap);
    });
}
ui.fdvAddSieveBtn.addEventListener('click', ()=>{
    if(!fdvCurrent) return;
    const v = parseFloat(ui.fdvAddSieveVal.value.replace(',','.'));
    if(isNaN(v)||v<=0 || v === PAN){ alert('Ugyldig sikt.'); return; }
    const rec = FDV[fdvCurrent.dept][fdvCurrent.frac];
    if(!rec.sieveReq.some(r=>Math.abs(r.sieve-v)<1e-6)){
        rec.sieveReq.push({sieve:v, min:null, max:null});
        rec.sieveReq.sort((a,b)=>b.sieve-a.sieve);
        drawFDVSieveTable(rec.sieveReq);
    }
    ui.fdvAddSieveVal.value='';
});
ui.fdvSaveBtn.addEventListener('click', ()=>{
    if(!fdvCurrent) return;
    const {dept, frac} = fdvCurrent;
    const rec = FDV[dept][frac] || {sieveReq:[]}; // Should be in memory from openFDVEditor
    rec.gradering = ui.fdvGradering.value.trim();
    rec.finstoffMin = ui.fdvFinstoffMin.value===''? null : parseFloat(ui.fdvFinstoffMin.value);
    rec.finstoffMax = ui.fdvFinstoffMax.value===''? null : parseFloat(ui.fdvFinstoffMax.value);
    rec.flis = ui.fdvFlis.value===''? null : parseFloat(ui.fdvFlis.value);
    rec.LA = ui.fdvLA.value===''? null : parseFloat(ui.fdvLA.value);
    rec.MD = ui.fdvMD.value===''? null : parseFloat(ui.fdvMD.value);
    rec.KM = ui.fdvKM.value===''? null : parseFloat(ui.fdvKM.value);
    rec.active = true;
    FDV[dept][frac] = rec;
    saveJSON(STORE_FDV, FDV);
    ui.fdvInactiveNote.classList.add('hidden');
    alert('FDV lagret og aktiv.');
    renderFDVList();
    // Oppdater Opprett-prøve selektorer
    refreshDeptSelects();
});
/* ======= Admin: Innstillinger (Logo) ======= */
function renderLogoSettings() {
    if (SETTINGS.logoDataURL) {
        ui.logoPreviewContainer.classList.remove('hidden');
        ui.logoPreview.src = SETTINGS.logoDataURL;
        ui.logoUpload.value = ''; // Clear file input
    } else {
        ui.logoPreviewContainer.classList.add('hidden');
        ui.logoPreview.src = '';
    }
}
ui.logoUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.type !== 'image/png') {
        alert('Vennligst last opp en PNG-fil.');
        ui.logoUpload.value = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
        SETTINGS.logoDataURL = event.target.result;
        saveSettings();
        renderLogoSettings();
        alert('Logoen er lagret.');
    };
    reader.readAsDataURL(file);
});
ui.logoClearBtn.addEventListener('click', (e) => {
    e.preventDefault();
    if (confirm('Er du sikker på at du vil fjerne logoen?')) {
        SETTINGS.logoDataURL = null;
        saveSettings();
        renderLogoSettings();
    }
});
/* ======= Header dropdown ======= */
ui.headerMenuBtn.addEventListener('click',(e)=>{
    e.stopPropagation();
    ui.headerDropdown.classList.toggle('show');
});
ui.editSampleBtn.addEventListener('click',(e)=>{
    e.preventDefault();
    ui.headerDropdown.classList.remove('show');
    const s=getActiveSample();
    if(!s) return;
    editSampleInline(s.id);
    // Note: selectSample(s.id) is called inside editSampleInline
});
ui.deleteSampleBtn.addEventListener('click',(e)=>{
    e.preventDefault();
    ui.headerDropdown.classList.remove('show');
    const s=getActiveSample();
    if(!s) return;
    if(confirm(`Slette prøve "${s.folgenummer}"?`)){
        samples=samples.filter(x=>x.id!==s.id);
        selectedSampleId=null;
        saveSamples();
        renderSampleList();
        showView(ui.welcomeView);}
});
ui.clearLogBtn.addEventListener('click',(e)=>{
    e.preventDefault();
    ui.headerDropdown.classList.remove('show');
    const s=getActiveSample();
    if(!s) return;
    if(confirm('Slette alle veiedata (Tara/Våt/Tørr/sikt) for denne prøven?')){
        s.sieveLog=[];
        s.taraWeight=null;
        s.wetWeight=null;
        s.dryWeight=null;
        s.flis.left=FLIS_LEFT.map(()=>null);
        s.flis.right=FLIS_RIGHT.map(()=>null);
        s.la.values = [null, null, null];
        s.md.values = [null, null, null];
        s.km.values = [null, null, null, null];
        currentSieveIndex=-1;
        weighingMode='none';
        renderSieveList(s);
        renderFlisLists(s);
        updateFlisResult(s);
        renderAnalysisList(s, 'la');
        updateAnalysisResult(s, 'la');
        renderAnalysisList(s, 'md');
        updateAnalysisResult(s, 'md');
        renderAnalysisList(s, 'km');
        updateAnalysisResult(s, 'km');
        updatePreliminaryWeights(s);
        updateModeUI(registerMode);
        ui.preliminaryInstruction.textContent='Data nullstilt. Velg handling.';
        resetAuto();
        saveSamples();
    }
});
// Event listeners for Preliminary Weights (click to activate weighing mode)
ui.taraWeight.closest('div').addEventListener('click', () => {
    weighingMode = 'tara';
    resetAuto();
    ui.preliminaryInstruction.textContent = 'Klar for Tara-vekt.';
});
ui.wetWeight.closest('div').addEventListener('click', () => {
    weighingMode = 'wet';
    resetAuto();
    ui.preliminaryInstruction.textContent = 'Klar for Våt-vekt.';
});
ui.dryWeight.closest('div').addEventListener('click', () => {
    weighingMode = 'dry';
    resetAuto();
    ui.preliminaryInstruction.textContent = 'Klar for Tørr-vekt.';
});
/* ======= Tilkobling ======= */
if(!('serial' in navigator)){
    ui.connectButton.disabled=true;
}
ui.connectButton.addEventListener('click',async()=>{
    try{
        port=await navigator.serial.requestPort();
        await port.open({baudRate:9600});
        keepReading=true;
        updateConn(true);
        readFromPort();
    } catch(e){
        console.error(e);
        updateConn(false);
    }
});
ui.disconnectButton.addEventListener('click',async()=>{
    if(!port) return;
    keepReading=false;
    if(reader) await reader.cancel().catch(()=>{});
});
function updateConn(isOn){
    ui.startSieveBtn.disabled = !isOn;
    if(isOn){
        ui.status.className=`${styles.statusBadge} ${styles.statusConnected}`;
        ui.status.innerHTML='<span>Tilkoblet</span>';
        ui.connectButton.disabled=true;
        ui.disconnectButton.disabled=false;
        ui.preliminaryInstruction.textContent='Velg veiing: Tara, Våt eller Tørr.';
    } else{
        ui.status.className=`${styles.statusBadge} ${styles.statusDisconnected}`;
        ui.status.innerHTML='<span>Frakoblet</span>';
        ui.connectButton.disabled=false;
        ui.disconnectButton.disabled=true;
        ui.preliminaryInstruction.textContent='Koble til vekt for å registrere.';
    }
}
function parseWeight(t){
    const m=t.match(/[-+]?\d+(?:[.,]\d+)?/);
    if(!m) return null;
    const n = n=parseFloat(m[0].replace(',','.'));
    return isNaN(n)?null:n;
}
function resetAuto(){
    stableStartWeight=null;
    stableStartTime=null;
    waitingForChange=false;
    lastCaptured=null;
}
function processWeightData(text){
    const w=parseWeight(text);
    if(w!=null) lastInstant=w;
    if(registerMode==='manual' || registerMode==='keyboard' || weighingMode==='none'|| w==null) return;
    if(waitingForChange && lastCaptured!=null){
        const changed=Math.abs(w-lastCaptured)>=1.0;
        if(!changed) return;
        waitingForChange=false;
        stableStartWeight=null;
        stableStartTime=null;
    }
    const now=Date.now();
    if(stableStartWeight==null){
        stableStartWeight=w;
        stableStartTime=now;
        return;
    }
    const within=Math.abs(w-stableStartWeight)<=TOL_G;
    if(!within){
        stableStartWeight=w;
        stableStartTime=now;
        return;
    }
    if(now-stableStartTime>=STAB_MS){
        const s=getActiveSample();
        if(!s) return;
        // Capture logic for auto mode
        if(weighingMode==='sieving'){
            logSieveWeight(w, false, true); // auto advance is true
        } else if(weighingMode==='tara'){
            s.taraWeight=w;
            weighingMode='none';
            updatePreliminaryWeights(s);
        } else if(weighingMode==='wet'){
            s.wetWeight=w;
            weighingMode='none';
            updatePreliminaryWeights(s);
        } else if(weighingMode==='dry'){
            s.dryWeight=w;
            weighingMode='none';
            updatePreliminaryWeights(s);
        } else if(weighingMode==='flis' && flisSel){
            setFlisCell(s, flisSel.side, flisSel.idx, w);
            advanceFlisSelection();
            renderFlisLists(s);
            updateFlisResult(s);
        } else if (['la', 'md', 'km'].includes(weighingMode) && analysisSel) {
            setAnalysisCell(s, weighingMode, analysisSel.idx, w);
            advanceAnalysisSelection();
            renderAnalysisList(s, weighingMode);
            updateAnalysisResult(s, weighingMode);
        }
        ui.preliminaryInstruction.textContent='Registrert.';
        saveSamples();
        lastCaptured=w;
        waitingForChange=true;
        stableStartWeight=null;
        stableStartTime=null;
    }
}
async function readFromPort(){
    reader=port.readable.getReader();
    const dec=new TextDecoder('windows-1252');
    let buf='';
    try{
        while(port && port.readable && keepReading){
            const {value,done}=await reader.read();
            if(done) break;
            buf+=dec.decode(value,{stream:true});
            const lines=buf.split(/\r\n|\n|\r/);
            buf=lines.pop();
            lines.forEach(l=>{
                if(l.trim()) processWeightData(l.trim());
            });
        }
    }catch(e){
        console.error('Lese-feil:',e);
    }finally{
        if(reader) reader.releaseLock();
        if(port) await port.close().catch(()=>{});
        port=null;
        updateConn(false);
        resetAuto();
    }
}
/* ======= Mode ======= */
function updateModeUI(mode) {
    ui.manualCaptureBtn.classList.add('hidden');
    ui.keyboardCaptureInput.classList.add('hidden');
    ui.keyboardCaptureBtn.classList.add('hidden');
    resetAuto(); // Important to reset stability checks
    if (mode === 'auto') {
         ui.preliminaryInstruction.textContent = port ? 'Automatisk: venter på stabil vekt.' : 'Automatisk modus krever tilkoblet vekt.';
    } else if (mode === 'manual') {
         ui.manualCaptureBtn.classList.remove('hidden');
         ui.preliminaryInstruction.textContent = 'Manuell: trykk "Registrer vekt nå".';
    } else if (mode === 'keyboard') {
         ui.keyboardCaptureInput.classList.remove('hidden');
         // Sieve button is only visible if we are in sieving mode AND keyboard mode
         if (weighingMode === 'sieving' && currentSieveIndex !== -1) {
             ui.keyboardCaptureBtn.classList.remove('hidden');
             ui.preliminaryInstruction.textContent = 'Tastatur: Skriv inn siktvekt og trykk "Registrer siktvekt" eller TAB/ENTER.';
         } else {
             ui.preliminaryInstruction.textContent = 'Tastatur: Velg felt. Bruk "Registrer vekt nå" for Tara/Våt/Tørr/Flis.';
             ui.manualCaptureBtn.classList.remove('hidden'); // Use manual capture button for pre-weighing/flis
         }
    }
}
ui.tabProveInfo.addEventListener('click', () => {
  ui.tabProveInfo.classList.add('tab-btn-active');
  [ui.tabGrad, ui.tabFlis, ui.tabLA, ui.tabMD, ui.tabKM, ui.tabfukt].forEach(tab => tab.classList.remove('tab-btn-active'));
  ui.proveInfoSection.classList.remove('hidden');
  [ui.gradSection, ui.flisSection, ui.laSection, ui.mdSection, ui.kmSection, ui.fuktSection].forEach(sec => sec.classList.add('hidden'));
  weighingMode = 'none';
  resetAuto();
  updateModeUI(registerMode);
  const s = getActiveSample();
  if (s) renderProveInfo(s);
});
ui.modeAuto.addEventListener('change',()=>{
    if(ui.modeAuto.checked){ registerMode='auto'; updateModeUI('auto'); }
});
ui.modeManual.addEventListener('change',()=>{
    if(ui.modeManual.checked){ registerMode='manual'; updateModeUI('manual'); }
});
ui.modeKeyb.addEventListener('change',()=>{
    if(ui.modeKeyb.checked){ registerMode='keyboard'; updateModeUI('keyboard'); }
});
ui.manualCaptureBtn.addEventListener('click',()=>captureManualWeight());
ui.keyboardCaptureBtn.addEventListener('click',()=>captureManualWeight(true));
// Listen for enter key in keyboard input
ui.keyboardCaptureInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        captureManualWeight(true);
    }
});
function captureManualWeight(isKeyboardSieve=false){
    const s=getActiveSample();
    if(!s) return;
    let w;
    if(isKeyboardSieve || (registerMode === 'keyboard' && weighingMode !== 'sieving')){
        w = parseFloat(ui.keyboardCaptureInput.value.replace(',','.'));
        if(isNaN(w)){ alert('Ugyldig vekt.'); return; }
    } else {
         // Manual (from scale)
        if(!port||!port.readable){ alert('Koble til vekt først.'); return; }
        w=lastInstant;
        if(w==null){ alert('Ingen gyldig måling enda.'); return; }
    }
    if(weighingMode==='none'){ alert('Velg Tara/Våt/Tørr, sikt eller flis-felt.'); return; }
    if(weighingMode==='sieving'){
        logSieveWeight(w, true, true);
        ui.keyboardCaptureInput.value = ''; // Clear input after capture
    } else if(weighingMode==='tara'){
        s.taraWeight=w;
        weighingMode='none';
        updatePreliminaryWeights(s);
        ui.keyboardCaptureInput.value = '';
    } else if(weighingMode==='wet'){
        s.wetWeight=w;
        weighingMode='none';
        updatePreliminaryWeights(s);
        ui.keyboardCaptureInput.value = '';
    } else if(weighingMode==='dry'){
        s.dryWeight=w;
        weighingMode='none';
        updatePreliminaryWeights(s);
        ui.keyboardCaptureInput.value = '';
    } else if(weighingMode==='flis' && flisSel){
        setFlisCell(s, flisSel.side, flisSel.idx, w);
        advanceFlisSelection();
        renderFlisLists(s);
        updateFlisResult(s);
        ui.keyboardCaptureInput.value = '';
    } else if (['la', 'md', 'km'].includes(weighingMode) && analysisSel) {
        setAnalysisCell(s, weighingMode, analysisSel.idx, w);
        advanceAnalysisSelection();
        renderAnalysisList(s, weighingMode);
        updateAnalysisResult(s, weighingMode);
        ui.keyboardCaptureInput.value = '';
    }
    ui.preliminaryInstruction.textContent='Registrert.';
    saveSamples();
    resetAuto();
}
function refreshProvetakerSelects() {
  // New sample form
  ui.provetakerSelect.innerHTML = '<option value="">(ingen)</option>';
  STRUCT.provetakere.forEach(p => {
    const o = document.createElement('option');
    o.value = p;
    o.textContent = p;
    ui.provetakerSelect.appendChild(o);
  });
  // Sort panel
  ui.sortProvetaker.innerHTML = '<option value="">(alle)</option>';
  STRUCT.provetakere.forEach(p => {
    const o = document.createElement('option');
    o.value = p;
    o.textContent = p;
    ui.sortProvetaker.appendChild(o);
  });
}
function renderProvetakereList() {
  ui.provetakerList.innerHTML = '';
  STRUCT.provetakere.forEach(p => {
    const li = document.createElement('li');
    li.className = 'flex items-center justify-between border rounded px-3 py-2';
    li.innerHTML = `<span>${p}</span><button class="text-red-600 text-sm">Slett</button>`;
    li.querySelector('button').addEventListener('click', () => {
      if (confirm(`Slette prøvetaker "${p}"?`)) {
        STRUCT.provetakere = STRUCT.provetakere.filter(x => x !== p);
        saveJSON(STORE_STRUCT, STRUCT);
        renderProvetakereList();
        refreshProvetakerSelects();
      }
    });
    ui.provetakerList.appendChild(li);
  });
}
function setFlisCell(s, side, idx, val){
    if(!s.flis) s.flis={left:FLIS_LEFT.map(()=>null), right:FLIS_RIGHT.map(()=>null), ok:false};
    if(side==='left') s.flis.left[idx]=val!=null?round2(val):null;
    else s.flis.right[idx]=val!=null?round2(val):null;
    saveSamples();
}
function setAnalysisCell(s, type, idx, val){
    if(!s[type]) s[type]={values: type === 'km' ? [null, null, null, null] : [null, null, null], ok:false};
    s[type].values[idx] = val != null ? round2(val) : null;
    saveSamples();
}
function advanceFlisSelection(){
    if(!flisSel) { flisSel={side:'left', idx:0}; return; }
    if(flisSel.side==='left') flisSel.side='right';
    else {
        flisSel.side='left';
        flisSel.idx=Math.min(flisSel.idx+1, FLIS_LEFT.length-1);
    }
    // Auto-focus next flis cell if in keyboard mode
    if (registerMode === 'keyboard') {
         const sideList = flisSel.side === 'left' ? ui.flisLeftList : ui.flisRightList;
         // Focus the whole row to make it 'active'
         const nextCell = sideList.querySelector(`div:nth-child(${flisSel.idx + 1})`);
         if (nextCell) nextCell.click(); // Simulate click to activate selection
    }
}
function advanceAnalysisSelection(){
    if(!analysisSel) { analysisSel={type: weighingMode, idx:0}; return; }
    const maxIdx = analysisSel.type === 'km' ? 3 : 2;
    analysisSel.idx = Math.min(analysisSel.idx + 1, maxIdx); // Max 3 or 4 fields
    // Auto-focus next if in keyboard mode
    if (registerMode === 'keyboard') {
        const listId = `${analysisSel.type}List`;
        const nextCell = ui[listId].querySelector(`div:nth-child(${analysisSel.idx + 1})`);
        if (nextCell) nextCell.click();
    }
}

function getNextSampleNumber() {
  let next = parseInt(localStorage.getItem('nextSampleNumber') || '1', 10);
  const folge = 'a' + next;
  next++;
  localStorage.setItem('nextSampleNumber', next.toString());
  return folge;
}
/* ======= Admin refresh ======= */
function refreshAdminViews(){
    refreshStructSelectors();
    refreshProvetakerSelects();
    renderLogoSettings();
    document.querySelectorAll('#adminApp > section').forEach(s=>s.classList.add('hidden'));
    document.getElementById('tab-struct').classList.remove('hidden');
}
/* ======= Init ======= */
ui.userSelect.value = currentUser;
ui.userSelect.addEventListener('change', ()=>{
    currentUser = ui.userSelect.value;
    saveUser();
});
async function init() {
  if (!document.getElementById('welcomeView')) return; // Skip if not in main.html to avoid null errors in app.html
  // Load all data asynchronously
  [samples, currentUser, STRUCT, FDV, SETTINGS] = await Promise.all([
    loadJSON(STORE_SAMPLES, []),
    loadJSON(STORE_USER, null),
    loadJSON(STORE_STRUCT, {departments: [], fractions: {}, provetakere: []}),
    loadJSON(STORE_FDV, {}),
    loadJSON(STORE_SETTINGS, {})
  ]);
  // Ensure initial 'Ekstern' setup (in STRUCT)
  if (!STRUCT.departments.includes('Ekstern')) {
    STRUCT.departments.push('Ekstern');
    STRUCT.fractions['Ekstern'] = [];
    saveJSON(STORE_STRUCT, STRUCT);
  }
  await loadLogo();
  refreshDeptSelects();
  refreshProvetakerSelects();
  ui.folgenummer.value = getCurrentNextFolge();
  renderProvetakereList();
  renderSampleList();
  showView(ui.welcomeView);
  updateModeUI(registerMode);
  ui.sortSampleStatus.value = 'underbehandling';
  
}
async function loadLogo() {
  if (SETTINGS.logoDataURL) return;
  try {
    const res = await fetch('pic/logoRapport.png');
    if (res.ok) {
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = (e) => {
        SETTINGS.logoDataURL = e.target.result;
        saveSettings();
        renderLogoSettings();
      };
      reader.readAsDataURL(blob);
    }
  } catch (e) {
    console.error('Failed to load logo from pic folder', e);
  }
}
init()