(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    REQUISITIONS: 'leyeco_requisitions',
    USERS_SIGNATURES: 'leyeco_users_signatures',
    CHANGE_REQUESTS: 'leyeco_sig_change_requests_v1',
    SIG_HISTORY: 'leyeco_sig_history_v1',
    CURRENT_USER: 'leyeco_current_user',
    USER_SIGNATURES: 'leyeco_user_signatures_v1',
    AOCS: 'leyeco_aocs_v1',
    PURCHASE_ORDERS: 'leyeco_pos_v1',
    ARCHIVE: 'leyeco_archive_v1',
    NOTIFICATIONS: 'leyeco_notifications_v1',
  };

  /**
   * Official FM-PUR-05 6-slot signatory workflow order.
   */
  const SIGNATORY_SLOTS = [
    {
      slotKey: 'requested_by',
      stageName: 'Requestor',
      boxTitle: 'Requested by:',
      roleLabel: 'Name & Signature',
    },
    {
      slotKey: 'recommending_approval',
      stageName: 'Department Head',
      boxTitle: 'Recommending Approval:',
      roleLabel: 'Section Head/ Div. Head/Department Head',
    },
    {
      slotKey: 'inventory_checked',
      stageName: 'Warehouse Section Head',
      boxTitle: 'Inventory Checked:',
      roleLabel: 'Warehouse Head',
    },
    {
      slotKey: 'budget_approved',
      stageName: 'Budget Officer',
      boxTitle: 'Budget Approved:',
      roleLabel: 'Acctg. Div. Supervisor/Budget Officer',
    },
    {
      slotKey: 'checked_by',
      stageName: 'Auditor',
      boxTitle: 'Checked by:',
      roleLabel: 'Internal Auditor',
    },
    {
      slotKey: 'approved_by',
      stageName: 'General Manager',
      boxTitle: 'Approved By:',
      roleLabel: 'General Manager',
    },
  ];

  const STAGE_FLOW = [
    'Department Head',
    'Warehouse Section Head',
    'Budget Officer',
    'Auditor',
    'General Manager',
    'BAC Canvassing',
  ];

  const ROLE_TO_SLOT = {
    Requestor: 'requested_by',
    'Department Head': 'recommending_approval',
    'Warehouse Section Head': 'inventory_checked',
    'Budget Officer': 'budget_approved',
    Auditor: 'checked_by',
    'General Manager': 'approved_by',
  };

  /**
   * Generates a crisp transparent-background cursive SVG signature data URL
   * so it floats cleanly right above the printed uppercase name on FM-PUR-05.
   */
  function makeSampleSignatureSvg(strokePath) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="96" viewBox="0 0 320 96">
      <path d="${strokePath}" fill="none" stroke="#0f172a" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const SAMPLE_SIGS = {
    requestor: makeSampleSignatureSvg(
      'M22,66 C38,20 58,24 52,68 C64,46 88,42 104,60 C120,76 144,30 168,54 C186,70 218,38 248,56 C272,68 292,46 304,50'
    ),
    deptHead: makeSampleSignatureSvg(
      'M20,68 C38,16 56,22 50,72 C52,82 76,36 96,46 C112,56 100,76 122,66 C144,54 162,24 176,62 C192,76 226,42 258,54 C280,62 296,48 308,44'
    ),
    warehouse: makeSampleSignatureSvg(
      'M18,64 C32,26 48,70 62,26 C74,66 94,24 110,64 C126,50 152,48 176,60 C200,72 232,34 264,54 C284,64 298,48 308,52'
    ),
    budgetOfficer: makeSampleSignatureSvg(
      'M24,62 C44,14 66,22 54,68 C64,46 92,42 108,62 C122,78 146,30 168,50 C186,68 210,36 234,60 C260,72 286,46 306,54'
    ),
    budgetOfficerNew: makeSampleSignatureSvg(
      'M20,66 C40,14 70,18 58,70 C70,38 100,42 118,62 C136,78 158,24 186,52 C204,68 232,30 258,60 C278,74 298,40 312,48'
    ),
    auditor: makeSampleSignatureSvg(
      'M18,70 C32,18 52,24 58,68 C74,28 92,26 104,66 C118,46 146,50 170,62 C198,74 232,32 268,56 C290,68 302,44 312,52'
    ),
    gm: makeSampleSignatureSvg(
      'M26,70 C50,14 72,18 78,68 C62,52 106,46 132,58 C158,70 176,28 200,60 C222,76 254,34 284,58 C298,68 308,44 314,50'
    ),
    bacSec: makeSampleSignatureSvg(
      'M22,64 C36,24 58,20 56,66 C66,46 92,42 110,58 C132,74 162,28 190,56 C214,68 250,36 296,54'
    ),
    bacMem1: makeSampleSignatureSvg(
      'M18,68 C40,18 62,28 54,68 C68,42 96,38 114,60 C138,76 170,28 206,58 C236,70 270,38 306,48'
    ),
    bacMem2: makeSampleSignatureSvg(
      'M24,62 C44,18 68,26 60,64 C74,40 104,48 124,62 C150,74 182,30 220,56 C252,70 282,42 308,52'
    ),
    bacChair: makeSampleSignatureSvg(
      'M20,70 C38,16 66,18 66,68 C82,38 112,34 134,58 C160,76 196,24 232,56 C262,74 288,36 312,48'
    ),
    purchaser: makeSampleSignatureSvg(
      'M20,66 C42,20 62,24 58,64 C74,40 100,36 118,56 C140,74 174,26 208,54 C236,70 272,38 306,50'
    ),
  };

  const BAC_COMMITTEE_SLOTS = [
    { key: 'BAC Secretary', label: 'BAC Secretary / TWG', defaultName: 'Engr. Thomas John C. Bureres' },
    { key: 'BAC Member', label: 'BAC Committee Member 1', defaultName: 'ABDON B. BRIT JR., MPM' },
    { key: 'BAC Member 2', label: 'BAC Committee Member 2', defaultName: 'FILOMENO TABADA JR.' },
    { key: 'BAC Chairperson', label: 'BAC Chairperson', defaultName: 'ENGR. DENNIS J. GASPANG' },
  ];

  function formatNow() {
    return new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatDateOnly(dateObj = new Date()) {
    return dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function createEmptySignatories(overrides = {}) {
    const base = {
      requested_by: {
        name: '',
        role_label: 'Name & Signature',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      recommending_approval: {
        name: 'Engr. Roberto Mendoza',
        role_label: 'Section Head/ Div. Head/Department Head',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      inventory_checked: {
        name: 'Ramonito Villanueva',
        role_label: 'Warehouse Head',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      budget_approved: {
        name: 'Elena Bautista',
        role_label: 'Acctg. Div. Supervisor/Budget Officer',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      checked_by: {
        name: 'Atty. Marco Navarro',
        role_label: 'Internal Auditor',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      approved_by: {
        name: 'Dir. Arturo Villanueva',
        role_label: 'General Manager',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
    };

    Object.keys(overrides).forEach((slotKey) => {
      if (base[slotKey]) {
        base[slotKey] = Object.assign({}, base[slotKey], overrides[slotKey]);
      }
    });

    return base;
  }

  function defaultUsersSignatures() {
    return {
      'Department Head': {
        key: 'Department Head',
        fullName: 'Engr. Roberto Mendoza',
        role: 'Department Head',
        roleLabel: 'Section Head/ Div. Head/Department Head',
        department: 'Engineering',
        gender: 'male',
        email: 'depthead@leyeco.com',
        specimenSignature: null, // Null initially so First-Login modal showcases on dept_head.html
        registeredAt: null,
        simulateFirstLogin: false,
      },
      'Warehouse Section Head': {
        key: 'Warehouse Section Head',
        fullName: 'Ramonito Villanueva',
        role: 'Warehouse Head',
        roleLabel: 'Warehouse Head',
        department: 'Warehouse',
        gender: 'male',
        email: 'warehouse@leyeco.com',
        specimenSignature: SAMPLE_SIGS.warehouse,
        registeredAt: 'Nov 14, 2026, 09:45 AM',
        simulateFirstLogin: false,
      },
      'Budget Officer': {
        key: 'Budget Officer',
        fullName: 'Elena Bautista',
        role: 'Budget Officer',
        roleLabel: 'Acctg. Div. Supervisor/Budget Officer',
        department: 'Finance',
        gender: 'female',
        email: 'budget@leyeco.com',
        specimenSignature: SAMPLE_SIGS.budgetOfficer,
        registeredAt: 'Nov 15, 2026, 09:10 AM',
        simulateFirstLogin: false,
      },
      Auditor: {
        key: 'Auditor',
        fullName: 'Atty. Marco Navarro',
        role: 'Auditor',
        roleLabel: 'Internal Auditor',
        department: 'Finance',
        gender: 'male',
        email: 'auditor@leyeco.com',
        specimenSignature: SAMPLE_SIGS.auditor,
        registeredAt: 'Nov 16, 2026, 02:20 PM',
        simulateFirstLogin: false,
      },
      'General Manager': {
        key: 'General Manager',
        fullName: 'Dir. Arturo Villanueva',
        role: 'General Manager',
        roleLabel: 'General Manager',
        department: 'Administration',
        gender: 'male',
        email: 'gm@leyeco.com',
        specimenSignature: SAMPLE_SIGS.gm,
        registeredAt: 'Nov 14, 2026, 08:30 AM',
        simulateFirstLogin: false,
      },
      'BAC Secretary': {
        key: 'BAC Secretary',
        fullName: 'Engr. Thomas John C. Bureres',
        role: 'BAC Secretary',
        roleLabel: 'BAC Secretary / TWG',
        department: 'BAC',
        gender: 'male',
        email: 'bacsec@leyeco.com',
        specimenSignature: SAMPLE_SIGS.bacSec,
        registeredAt: 'Dec 07, 2026, 09:05 AM',
        simulateFirstLogin: false,
      },
      'BAC Member': {
        key: 'BAC Member',
        fullName: 'ABDON B. BRIT JR., MPM',
        role: 'BAC Member',
        roleLabel: 'BAC Committee Member 1',
        department: 'BAC',
        gender: 'male',
        email: 'bacmember1@leyeco.com',
        specimenSignature: SAMPLE_SIGS.bacMem1,
        registeredAt: 'Nov 14, 2026, 08:40 AM',
        simulateFirstLogin: false,
      },
      'BAC Member 2': {
        key: 'BAC Member 2',
        fullName: 'FILOMENO TABADA JR.',
        role: 'BAC Member',
        roleLabel: 'BAC Committee Member 2',
        department: 'BAC',
        gender: 'male',
        email: 'bacmember2@leyeco.com',
        specimenSignature: SAMPLE_SIGS.bacMem2,
        registeredAt: 'Nov 14, 2026, 08:45 AM',
        simulateFirstLogin: false,
      },
      'BAC Member 3': {
        key: 'BAC Member 3',
        fullName: 'HAIDE M. MORANTE, CPA',
        role: 'BAC Member',
        roleLabel: 'BAC Committee Member 3',
        department: 'BAC',
        gender: 'female',
        email: 'bacmember3@leyeco.com',
        specimenSignature: SAMPLE_SIGS.bacMem1,
        registeredAt: 'Nov 14, 2026, 08:46 AM',
        simulateFirstLogin: false,
      },
      'BAC Vice-Chairperson': {
        key: 'BAC Vice-Chairperson',
        fullName: 'EDUARDO QUILAQUIL',
        role: 'BAC Vice-Chairperson',
        roleLabel: 'BAC Vice -Chairperson',
        department: 'BAC',
        gender: 'male',
        email: 'bacvicechair@leyeco.com',
        specimenSignature: SAMPLE_SIGS.bacMem2,
        registeredAt: 'Nov 14, 2026, 08:47 AM',
        simulateFirstLogin: false,
      },
      'BAC Chairperson': {
        key: 'BAC Chairperson',
        fullName: 'ENGR. DENNIS J. GASPANG',
        role: 'BAC Chairperson',
        roleLabel: 'BAC Chairperson',
        department: 'BAC',
        gender: 'male',
        email: 'bacchair@leyeco.com',
        specimenSignature: SAMPLE_SIGS.bacChair,
        registeredAt: 'Nov 14, 2026, 08:55 AM',
        simulateFirstLogin: false,
      },
      Purchaser: {
        key: 'Purchaser',
        fullName: 'Lorna Mercado',
        role: 'Purchaser',
        roleLabel: 'Procurement Officer',
        department: 'Procurement',
        gender: 'female',
        email: 'purchaser@leyeco.com',
        specimenSignature: SAMPLE_SIGS.purchaser,
        registeredAt: 'Nov 14, 2026, 08:58 AM',
        simulateFirstLogin: false,
      },
      'Warehouse Head': {
        key: 'Warehouse Head',
        fullName: 'Ramonito Villanueva',
        role: 'Warehouse Head',
        roleLabel: 'Warehouse Head',
        department: 'Warehouse',
        gender: 'male',
        email: 'warehouse@leyeco.com',
        specimenSignature: SAMPLE_SIGS.warehouse,
        registeredAt: 'Nov 14, 2026, 09:00 AM',
        simulateFirstLogin: false,
      },
    };
  }

  function defaultRequisitions() {
    return [
      {
        id: 101,
        rf_control_no: 'RF-2026-001',
        date: 'Dec 07, 2026',
        department: 'Engineering',
        requestor: 'Engr. Carlo Reyes',
        purpose: 'Distribution line preventive maintenance and Feeder 3 conductor replacement',
        current_stage: 'Department Head',
        status: 'Pending Approval',
        items: [
          {
            qty: 120,
            unit: 'meter',
            description: 'ACSR Conductor Wire #2 AWG',
            est_unit_cost: 95,
            warehouse_inventory: '',
            balance_for_purchase: '',
            remarks: 'Urgent line rehab',
          },
          {
            qty: 20,
            unit: 'pc',
            description: 'Suspension Clamp Heavy Duty Aluminum',
            est_unit_cost: 240,
            warehouse_inventory: '',
            balance_for_purchase: '',
            remarks: 'Standard NEA spec',
          },
          {
            qty: 15,
            unit: 'pc',
            description: 'Pin Insulator 15kV Porcelain',
            est_unit_cost: 420,
            warehouse_inventory: '',
            balance_for_purchase: '',
            remarks: 'Replacement spares',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Engr. Carlo Reyes',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 07, 2026, 09:15 AM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Carlo Reyes',
            role: 'Requestor',
            slotKey: 'requested_by',
            action: 'Submitted & Signed',
            remarks: 'Submitted official FM-PUR-05 requisition for Feeder 3 maintenance.',
            timestamp: 'Dec 07, 2026, 09:15 AM',
            signatureDataUrl: SAMPLE_SIGS.requestor,
          },
        ],
      },
      {
        id: 102,
        rf_control_no: 'RF-2026-002',
        date: 'Dec 06, 2026',
        department: 'Finance',
        requestor: 'Ana Mae Cruz',
        purpose: 'Monthly billing operations thermal receipt rolls and laser toner replenishment',
        current_stage: 'Warehouse Section Head',
        status: 'Pending Approval',
        items: [
          {
            qty: 10,
            unit: 'box',
            description: 'Thermal Billing Roll 80mm x 70mm',
            est_unit_cost: 850,
            warehouse_inventory: '2 boxes',
            balance_for_purchase: '8 boxes',
            remarks: 'For main & area tellers',
          },
          {
            qty: 3,
            unit: 'pc',
            description: 'Laser Toner Cartridge TN-2380 (Original)',
            est_unit_cost: 3400,
            warehouse_inventory: '0 pc',
            balance_for_purchase: '3 pcs',
            remarks: 'Billing printer backup',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Ana Mae Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 06, 2026, 01:40 PM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 06, 2026, 03:18 PM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Ana Mae Cruz',
            role: 'Requestor',
            slotKey: 'requested_by',
            action: 'Submitted & Signed',
            remarks: 'Submitted for Q4 billing cycle.',
            timestamp: 'Dec 06, 2026, 01:40 PM',
            signatureDataUrl: SAMPLE_SIGS.requestor,
          },
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'Verified urgent billing supplies requirement.',
            timestamp: 'Dec 06, 2026, 03:18 PM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
        ],
      },
      {
        id: 103,
        rf_control_no: 'RF-2026-003',
        date: 'Dec 05, 2026',
        department: 'IT',
        requestor: 'Kristine Salgado',
        purpose: 'Uninterruptible Power Supply (UPS) units for SCADA substation monitoring terminals',
        current_stage: 'Budget Officer',
        status: 'Pending Approval',
        items: [
          {
            qty: 3,
            unit: 'unit',
            description: 'Smart-UPS 1500VA / 1000W Pure Sinewave',
            est_unit_cost: 14500,
            warehouse_inventory: '0 unit',
            balance_for_purchase: '3 units',
            remarks: 'Critical SCADA uptime',
          },
          {
            qty: 4,
            unit: 'pc',
            description: 'Heavy-Duty Surge Protector 6-Outlet',
            est_unit_cost: 1250,
            warehouse_inventory: '1 pc',
            balance_for_purchase: '3 pcs',
            remarks: 'Server rack protection',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Kristine Salgado',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 05, 2026, 10:12 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 05, 2026, 01:25 PM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 05, 2026, 04:05 PM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'Endorsed for substation telemetry uptime.',
            timestamp: 'Dec 05, 2026, 01:25 PM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Ramonito Villanueva',
            role: 'Warehouse Section Head',
            slotKey: 'inventory_checked',
            action: 'Approved',
            remarks: 'Checked stockroom: 0 UPS and 1 surge protector available.',
            timestamp: 'Dec 05, 2026, 04:05 PM',
            signatureDataUrl: SAMPLE_SIGS.warehouse,
          },
        ],
      },
      {
        id: 104,
        rf_control_no: 'RF-2026-004',
        date: 'Dec 04, 2026',
        department: 'Warehouse',
        requestor: 'Juan Dela Cruz',
        purpose: 'Dielectric PPE and safety equipment for distribution line maintenance crews',
        current_stage: 'Auditor',
        status: 'Pending Approval',
        items: [
          {
            qty: 6,
            unit: 'pair',
            description: 'Dielectric Safety Boots (ASTM F2413)',
            est_unit_cost: 2450,
            warehouse_inventory: '0 pair',
            balance_for_purchase: '6 pairs',
            remarks: 'OSH compliance',
          },
          {
            qty: 4,
            unit: 'pair',
            description: 'Insulated Lineman Rubber Gloves Class 2',
            est_unit_cost: 3800,
            warehouse_inventory: '0 pair',
            balance_for_purchase: '4 pairs',
            remarks: '17kV max use rating',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Juan Dela Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 04, 2026, 09:30 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 04, 2026, 11:45 AM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 04, 2026, 02:10 PM',
            status: 'signed',
          },
          budget_approved: {
            name: 'Elena Bautista',
            signature_data_url: SAMPLE_SIGS.budgetOfficer,
            signed_at: 'Dec 05, 2026, 09:20 AM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'OSH compliance priority.',
            timestamp: 'Dec 04, 2026, 11:45 AM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Ramonito Villanueva',
            role: 'Warehouse Section Head',
            slotKey: 'inventory_checked',
            action: 'Approved',
            remarks: 'Zero stock on hand; full quantity for purchase.',
            timestamp: 'Dec 04, 2026, 02:10 PM',
            signatureDataUrl: SAMPLE_SIGS.warehouse,
          },
          {
            approverName: 'Elena Bautista',
            role: 'Budget Officer',
            slotKey: 'budget_approved',
            action: 'Approved',
            remarks: 'Charged to Safety & Welfare budget code 510-04.',
            timestamp: 'Dec 05, 2026, 09:20 AM',
            signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
          },
        ],
      },
      {
        id: 105,
        rf_control_no: 'RF-2026-005',
        date: 'Dec 03, 2026',
        department: 'Administration',
        requestor: 'Juan Dela Cruz',
        purpose: 'Annual substation transformer oil dielectric testing & filtration kit',
        current_stage: 'General Manager',
        status: 'Pending Approval',
        items: [
          {
            qty: 2,
            unit: 'drum',
            description: 'Inhibited Insulating Transformer Oil (200L)',
            est_unit_cost: 28500,
            warehouse_inventory: '0 drum',
            balance_for_purchase: '2 drums',
            remarks: 'IEC 60296 compliant',
          },
          {
            qty: 1,
            unit: 'set',
            description: 'Oil Sampling Syringe & Test Bottle Kit',
            est_unit_cost: 6400,
            warehouse_inventory: '0 set',
            balance_for_purchase: '1 set',
            remarks: 'For Tunga Substation',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Juan Dela Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 03, 2026, 08:50 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 03, 2026, 10:30 AM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 03, 2026, 01:45 PM',
            status: 'signed',
          },
          budget_approved: {
            name: 'Elena Bautista',
            signature_data_url: SAMPLE_SIGS.budgetOfficer,
            signed_at: 'Dec 04, 2026, 09:15 AM',
            status: 'signed',
          },
          checked_by: {
            name: 'Atty. Marco Navarro',
            signature_data_url: SAMPLE_SIGS.auditor,
            signed_at: 'Dec 05, 2026, 03:40 PM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Engr. Roberto Mendoza',
            role: 'Department Head',
            slotKey: 'recommending_approval',
            action: 'Approved',
            remarks: 'Scheduled substation PM.',
            timestamp: 'Dec 03, 2026, 10:30 AM',
            signatureDataUrl: SAMPLE_SIGS.deptHead,
          },
          {
            approverName: 'Ramonito Villanueva',
            role: 'Warehouse Section Head',
            slotKey: 'inventory_checked',
            action: 'Approved',
            remarks: 'Verified no drums remaining in warehouse.',
            timestamp: 'Dec 03, 2026, 01:45 PM',
            signatureDataUrl: SAMPLE_SIGS.warehouse,
          },
          {
            approverName: 'Elena Bautista',
            role: 'Budget Officer',
            slotKey: 'budget_approved',
            action: 'Approved',
            remarks: 'Covered under Substation Maintenance CapEx.',
            timestamp: 'Dec 04, 2026, 09:15 AM',
            signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
          },
          {
            approverName: 'Atty. Marco Navarro',
            role: 'Auditor',
            slotKey: 'checked_by',
            action: 'Approved',
            remarks: 'Pricing and technical specs verified compliant.',
            timestamp: 'Dec 05, 2026, 03:40 PM',
            signatureDataUrl: SAMPLE_SIGS.auditor,
          },
        ],
      },
      {
        id: 106,
        rf_control_no: 'RF-2026-006',
        date: 'Dec 02, 2026',
        department: 'Engineering',
        requestor: 'Juan Dela Cruz',
        purpose: 'Feeder 2 pole line hardware & primary distribution conductor expansion',
        current_stage: 'BAC Canvassing',
        status: 'Approved',
        items: [
          {
            qty: 120,
            unit: 'meter',
            description: 'ACSR Conductor Wire #2 AWG',
            est_unit_cost: 95,
            warehouse_inventory: '0 meter',
            balance_for_purchase: '120 meters',
            remarks: 'Approved for BAC canvass',
          },
          {
            qty: 20,
            unit: 'pc',
            description: 'Suspension Clamp Heavy Duty Aluminum',
            est_unit_cost: 240,
            warehouse_inventory: '0 pc',
            balance_for_purchase: '20 pcs',
            remarks: 'Standard NEA spec',
          },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Juan Dela Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 02, 2026, 08:30 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 02, 2026, 10:15 AM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 02, 2026, 01:20 PM',
            status: 'signed',
          },
          budget_approved: {
            name: 'Elena Bautista',
            signature_data_url: SAMPLE_SIGS.budgetOfficer,
            signed_at: 'Dec 02, 2026, 03:40 PM',
            status: 'signed',
          },
          checked_by: {
            name: 'Atty. Marco Navarro',
            signature_data_url: SAMPLE_SIGS.auditor,
            signed_at: 'Dec 03, 2026, 09:05 AM',
            status: 'signed',
          },
          approved_by: {
            name: 'Dir. Arturo Villanueva',
            signature_data_url: SAMPLE_SIGS.gm,
            signed_at: 'Dec 03, 2026, 11:10 AM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Juan Dela Cruz',
            role: 'Requestor',
            slotKey: 'requested_by',
            action: 'Submitted & Signed',
            remarks: 'Submitted for Feeder 2 expansion.',
            timestamp: 'Dec 02, 2026, 08:30 AM',
            signatureDataUrl: SAMPLE_SIGS.requestor,
          },
          {
            approverName: 'Dir. Arturo Villanueva',
            role: 'General Manager',
            slotKey: 'approved_by',
            action: 'Final Approved',
            remarks: 'Approved for BAC canvassing & AOC processing.',
            timestamp: 'Dec 03, 2026, 11:10 AM',
            signatureDataUrl: SAMPLE_SIGS.gm,
          },
        ],
      },
      {
        id: 120,
        rf_control_no: 'RF-2026-020',
        date: 'Dec 17, 2026',
        department: 'TSD (TECHNICAL SERVICES DEPARTMENT)',
        requestor: 'Juan Dela Cruz',
        purpose:
          '20-item bulk procurement of distribution line hardware, protection devices, and line crew materials for Feeder 1–3 rehabilitation.',
        current_stage: 'BAC Canvassing',
        status: 'Approved',
        submitted_by_role: 'Requestor',
        items: [
          { qty: 15, unit: 'pcs', description: 'ACSR Bare Aluminum Conductor #2 AWG (per 100m coil)', est_unit_cost: 3450, source_of_fund: 'CAPEX 2026', brand: 'Phelps Dodge', warehouse_inventory: '2 pcs', balance_for_purchase: '15 pcs', remarks: 'Feeder 1' },
          { qty: 24, unit: 'pcs', description: 'Porcelain Pin-Type Insulator 15kV ANSI 55-4', est_unit_cost: 420, source_of_fund: 'CAPEX 2026', brand: 'NGK', warehouse_inventory: '6 pcs', balance_for_purchase: '24 pcs', remarks: 'NEA Std' },
          { qty: 20, unit: 'pcs', description: 'Suspension Insulator Polymer 15kV Dead-End', est_unit_cost: 890, source_of_fund: 'CAPEX 2026', brand: 'Hubbell', warehouse_inventory: '0 pc', balance_for_purchase: '20 pcs', remarks: 'Dead-end' },
          { qty: 12, unit: 'sets', description: 'Galvanized Steel Crossarm 3"x4"x8ft with Braces', est_unit_cost: 1650, source_of_fund: 'CAPEX 2026', brand: 'PhilSteel', warehouse_inventory: '4 sets', balance_for_purchase: '12 sets', remarks: 'Hot-dip' },
          { qty: 30, unit: 'pcs', description: 'Machine Bolt 5/8" x 12" Hot-Dip Galvanized w/ Nut', est_unit_cost: 95, source_of_fund: 'CAPEX 2026', brand: 'Apex', warehouse_inventory: '10 pcs', balance_for_purchase: '30 pcs', remarks: 'Pole mtg' },
          { qty: 18, unit: 'pcs', description: 'Double Arming Bolt 5/8" x 16" Galvanized', est_unit_cost: 145, source_of_fund: 'CAPEX 2026', brand: 'Apex', warehouse_inventory: '5 pcs', balance_for_purchase: '18 pcs', remarks: 'Crossarm' },
          { qty: 40, unit: 'pcs', description: 'Square Washer 2-1/4" x 2-1/4" x 3/16" HDG', est_unit_cost: 32, source_of_fund: 'CAPEX 2026', brand: 'Apex', warehouse_inventory: '20 pcs', balance_for_purchase: '40 pcs', remarks: 'Standard' },
          { qty: 10, unit: 'sets', description: 'Fuse Cutout Assembly 15kV 100A Polymer', est_unit_cost: 2850, source_of_fund: 'CAPEX 2026', brand: 'ABB', warehouse_inventory: '2 sets', balance_for_purchase: '10 sets', remarks: 'Feeder tap' },
          { qty: 10, unit: 'pcs', description: 'Lightning Arrester 10kV Distribution Class Polymer', est_unit_cost: 2150, source_of_fund: 'CAPEX 2026', brand: 'Cooper', warehouse_inventory: '1 pc', balance_for_purchase: '10 pcs', remarks: 'Surge prot' },
          { qty: 50, unit: 'pcs', description: 'Fuse Link Type K 15A Universal Button Head', est_unit_cost: 85, source_of_fund: 'OPEX 2026', brand: 'S&C', warehouse_inventory: '12 pcs', balance_for_purchase: '50 pcs', remarks: 'Spare' },
          { qty: 25, unit: 'pcs', description: 'Hot Line Clamp Bronze #2 to 2/0 ACSR', est_unit_cost: 460, source_of_fund: 'CAPEX 2026', brand: 'Burndy', warehouse_inventory: '4 pcs', balance_for_purchase: '25 pcs', remarks: 'Live tap' },
          { qty: 35, unit: 'pcs', description: 'Parallel Groove Clamp Aluminum 2-Bolt', est_unit_cost: 165, source_of_fund: 'CAPEX 2026', brand: 'Burndy', warehouse_inventory: '8 pcs', balance_for_purchase: '35 pcs', remarks: 'Jumper' },
          { qty: 8, unit: 'rolls', description: 'Guy Wire 3/8" High-Strength 7-Strand Galvanized (50m)', est_unit_cost: 2400, source_of_fund: 'CAPEX 2026', brand: 'Pacific', warehouse_inventory: '1 roll', balance_for_purchase: '8 rolls', remarks: 'Anchoring' },
          { qty: 16, unit: 'pcs', description: 'Guy Grip Dead-End Preformed 3/8" Galvanized', est_unit_cost: 210, source_of_fund: 'CAPEX 2026', brand: 'PLP', warehouse_inventory: '3 pcs', balance_for_purchase: '16 pcs', remarks: 'Guying' },
          { qty: 12, unit: 'pcs', description: 'Anchor Rod Thimble Eye 5/8" x 7ft Galvanized', est_unit_cost: 780, source_of_fund: 'CAPEX 2026', brand: 'Joslyn', warehouse_inventory: '0 pc', balance_for_purchase: '12 pcs', remarks: 'Guy anchor' },
          { qty: 12, unit: 'pcs', description: 'Copperweld Ground Rod 5/8" x 8ft w/ Clamp', est_unit_cost: 690, source_of_fund: 'CAPEX 2026', brand: 'Erico', warehouse_inventory: '2 pcs', balance_for_purchase: '12 pcs', remarks: 'Grounding' },
          { qty: 6, unit: 'rolls', description: 'Duplex Service Drop Wire #6 AWG Aluminum (150m)', est_unit_cost: 4950, source_of_fund: 'OPEX 2026', brand: 'Philflex', warehouse_inventory: '1 roll', balance_for_purchase: '6 rolls', remarks: 'Service' },
          { qty: 14, unit: 'pcs', description: 'Secondary Rack 3-Wire Heavy Duty w/ Spools', est_unit_cost: 540, source_of_fund: 'CAPEX 2026', brand: 'Joslyn', warehouse_inventory: '3 pcs', balance_for_purchase: '14 pcs', remarks: 'Secondary' },
          { qty: 30, unit: 'rolls', description: 'High-Voltage Rubber Splicing Tape 3M Scotch 23', est_unit_cost: 385, source_of_fund: 'OPEX 2026', brand: '3M', warehouse_inventory: '5 rolls', balance_for_purchase: '30 rolls', remarks: 'Insulation' },
          { qty: 40, unit: 'rolls', description: 'Vinyl Electrical Tape Heavy Duty 19mm x 20m', est_unit_cost: 115, source_of_fund: 'OPEX 2026', brand: '3M', warehouse_inventory: '10 rolls', balance_for_purchase: '40 rolls', remarks: 'Line crew' },
        ],
        signatories: createEmptySignatories({
          requested_by: {
            name: 'Juan Dela Cruz',
            signature_data_url: SAMPLE_SIGS.requestor,
            signed_at: 'Dec 17, 2026, 08:05 AM',
            status: 'signed',
          },
          recommending_approval: {
            name: 'Engr. Roberto Mendoza',
            signature_data_url: SAMPLE_SIGS.deptHead,
            signed_at: 'Dec 17, 2026, 08:10 AM',
            status: 'signed',
          },
          inventory_checked: {
            name: 'Ramonito Villanueva',
            signature_data_url: SAMPLE_SIGS.warehouse,
            signed_at: 'Dec 17, 2026, 08:15 AM',
            status: 'signed',
          },
          budget_approved: {
            name: 'Abraham Mendiola Abarca, Jr.',
            signature_data_url: SAMPLE_SIGS.budgetOfficer,
            signed_at: 'Dec 17, 2026, 08:18 AM',
            status: 'signed',
          },
          checked_by: {
            name: 'Renee Aguirre Ong, CPA',
            signature_data_url: SAMPLE_SIGS.auditor,
            signed_at: 'Dec 17, 2026, 08:22 AM',
            status: 'signed',
          },
          approved_by: {
            name: 'Dr. Allan Lamparaz Laniba, OFS',
            signature_data_url: SAMPLE_SIGS.gm,
            signed_at: 'Dec 17, 2026, 08:25 AM',
            status: 'signed',
          },
        }),
        approval_history: [
          {
            approverName: 'Juan Dela Cruz',
            role: 'Requestor',
            slotKey: 'requested_by',
            action: 'Submitted & Signed',
            remarks: 'Submitted 20-item bulk Feeder 1–3 rehabilitation requisition.',
            timestamp: 'Dec 17, 2026, 08:05 AM',
            signatureDataUrl: SAMPLE_SIGS.requestor,
          },
          {
            approverName: 'Dr. Allan Lamparaz Laniba, OFS',
            role: 'General Manager',
            slotKey: 'approved_by',
            action: 'Final Approved',
            remarks: 'Approved for BAC canvassing & Purchase Order issuance.',
            timestamp: 'Dec 17, 2026, 08:25 AM',
            signatureDataUrl: SAMPLE_SIGS.gm,
          },
        ],
      },
    ];
  }

  function defaultChangeRequests() {
    return [
      {
        id: 1,
        roleKey: 'Budget Officer',
        approverName: 'Elena Bautista',
        role: 'Budget Officer',
        department: 'Finance',
        currentSignature: SAMPLE_SIGS.budgetOfficer,
        proposedName: 'Elena Bautista-Cruz',
        proposedSignature: SAMPLE_SIGS.budgetOfficerNew,
        reason: 'Updated legal surname following civil registry update.',
        status: 'pending',
        submittedAt: 'Dec 07, 2026, 04:30 PM',
        reviewedAt: null,
      },
    ];
  }

  function defaultSigHistory() {
    return [
      {
        id: 1,
        roleKey: 'General Manager',
        approverName: 'Dir. Arturo Villanueva',
        role: 'General Manager',
        department: 'Administration',
        signatureDataUrl: SAMPLE_SIGS.gm,
        status: 'Active',
        reason: 'Initial signature registration upon onboarding',
        timestamp: 'Nov 14, 2026, 08:30 AM',
      },
      {
        id: 2,
        roleKey: 'Warehouse Section Head',
        approverName: 'Ramonito Villanueva',
        role: 'Warehouse Head',
        department: 'Warehouse',
        signatureDataUrl: SAMPLE_SIGS.warehouse,
        status: 'Active',
        reason: 'Initial signature registration upon onboarding',
        timestamp: 'Nov 14, 2026, 09:45 AM',
      },
      {
        id: 3,
        roleKey: 'Budget Officer',
        approverName: 'Elena Bautista',
        role: 'Budget Officer',
        department: 'Finance',
        signatureDataUrl: SAMPLE_SIGS.budgetOfficer,
        status: 'Active',
        reason: 'Initial signature registration upon onboarding',
        timestamp: 'Nov 15, 2026, 09:10 AM',
      },
      {
        id: 4,
        roleKey: 'Auditor',
        approverName: 'Atty. Marco Navarro',
        role: 'Auditor',
        department: 'Finance',
        signatureDataUrl: SAMPLE_SIGS.auditor,
        status: 'Active',
        reason: 'Initial signature registration upon onboarding',
        timestamp: 'Nov 16, 2026, 02:20 PM',
      },
    ];
  }

  function readJson(key, fallbackFactory) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        const initial = fallbackFactory();
        localStorage.setItem(key, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw);
    } catch (e) {
      return fallbackFactory();
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  /* --------------------------------------------------------------------------
   * MySQL + PHP Backend Sync Engine (`php/api/*.php`) with In-Tab Subscribers
   * ----------------------------------------------------------------------- */
  const inTabSubscribers = new Set();
  const quoteCellTimers = {};
  let serverHydrated = false;
  let syncPromise = null;
  let lastFocusSyncAt = 0;

  function notifyStoreListeners(changedKey = null) {
    inTabSubscribers.forEach((cb) => {
      try {
        cb(changedKey);
      } catch (err) {
        // ignore listener error
      }
    });
    global.LeyecoUserPopover?.refreshNotifications?.();
    global.dispatchEvent(new CustomEvent('leyeco:store-synced', { detail: { key: changedKey } }));
  }

  function applyServerPayload(data) {
    if (!data || typeof data !== 'object') return;
    let touched = false;

    if (data.profiles && typeof data.profiles === 'object') {
      writeJson(STORAGE_KEYS.USERS_SIGNATURES, data.profiles);
      touched = true;
    }
    if (data.userSignatures && typeof data.userSignatures === 'object') {
      const mergedUserSigs = Object.assign({}, getUserSignatures(), data.userSignatures);
      writeJson(STORAGE_KEYS.USER_SIGNATURES, mergedUserSigs);
      touched = true;
    }
    if (Array.isArray(data.requisitions)) {
      writeJson(STORAGE_KEYS.REQUISITIONS, sortRequisitionsNewestFirst(data.requisitions));
      touched = true;
    }
    if (Array.isArray(data.changeRequests)) {
      writeJson(STORAGE_KEYS.CHANGE_REQUESTS, data.changeRequests);
      touched = true;
    }
    if (Array.isArray(data.sigHistory)) {
      writeJson(STORAGE_KEYS.SIG_HISTORY, data.sigHistory);
      touched = true;
    }
    if (Array.isArray(data.aocs)) {
      writeJson(STORAGE_KEYS.AOCS, data.aocs);
      touched = true;
    }
    if (Array.isArray(data.purchaseOrders)) {
      writeJson(STORAGE_KEYS.PURCHASE_ORDERS, data.purchaseOrders);
      touched = true;
    }
    if (Array.isArray(data.archive)) {
      writeJson(STORAGE_KEYS.ARCHIVE, data.archive);
      touched = true;
    }
    if (Array.isArray(data.notifications)) {
      writeJson(STORAGE_KEYS.NOTIFICATIONS, data.notifications);
      touched = true;
    }

    if (touched) {
      serverHydrated = true;
      notifyStoreListeners(null);
    }
  }

  function handleUnauthorizedResponse(status, data) {
    if (status === 401) {
      try {
        const cur = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
        if (cur && cur.authSource === 'local_offline') return;
      } catch (e) {
        // ignore
      }
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      window.location.replace((data && data.redirect) || '../auth/index.html?auth=expired');
    } else if (status === 403 && data && data.authorized === false && data.redirect) {
      window.location.replace(data.redirect);
    }
  }

  async function apiPost(endpoint, payload) {
    try {
      const route = `api/${String(endpoint || '').replace(/\.php$/i, '')}`;
      const res = await global.LeyecoData.fetch(route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) return null;
      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse(res.status, data);
        return null;
      }
      if (res.ok && data && data.success) {
        applyServerPayload(data);
        return data;
      }
    } catch (err) {
      // Offline localStorage mode continues cleanly
    }
    return null;
  }

  async function syncFromServer() {
    if (syncPromise) return syncPromise;
    syncPromise = (async () => {
      try {
        const res = await global.LeyecoData.fetch('api/state', {
          method: 'GET',
          cache: 'no-store',
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return false;
        const data = await res.json();
        if (res.status === 401 || res.status === 403) {
          handleUnauthorizedResponse(res.status, data);
          return false;
        }
        if (res.ok && data && data.success) {
          applyServerPayload(data);
          return true;
        }
      } catch (err) {
        // Server offline
      } finally {
        syncPromise = null;
      }
      return false;
    })();
    return syncPromise;
  }

  function pushCloud(taskFn) {
    const sdk = global.LeyecoFirebaseSDK;
    if (!sdk || typeof taskFn !== 'function') return;
    Promise.resolve(sdk.ready)
      .then(() => {
        if (!sdk.isSignedIn()) return;
        return taskFn(sdk);
      })
      .catch((err) => {
        console.error('Cloud sync error:', err);
      });
  }

  function startCloudLiveSyncIfSignedIn() {
    const sdk = global.LeyecoFirebaseSDK;
    if (!sdk || !sdk.isSignedIn()) return;
    let activeUser = null;
    try {
      activeUser = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
    } catch (e) {
      activeUser = null;
    }
    sdk.startLiveSync(activeUser, (partial) => {
      if (!partial) return;
      const merged = {};
      if (partial.profiles && Object.keys(partial.profiles).length) {
        merged.profiles = Object.assign({}, getProfiles(), partial.profiles);
      }
      if (partial.userSignatures && Object.keys(partial.userSignatures).length) {
        merged.userSignatures = Object.assign({}, getUserSignatures(), partial.userSignatures);
      }
      if (Array.isArray(partial.requisitions) && partial.requisitions.length) {
        merged.requisitions = partial.requisitions;
      }
      if (Array.isArray(partial.aocs) && partial.aocs.length) {
        merged.aocs = mergeAocsWithCloud(
          readJson(STORAGE_KEYS.AOCS, defaultAocs),
          partial.aocs
        );
      }
      if (Array.isArray(partial.purchaseOrders) && partial.purchaseOrders.length) {
        merged.purchaseOrders = mergePurchaseOrdersWithCloud(
          readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders),
          partial.purchaseOrders
        );
      }
      if (Array.isArray(partial.changeRequests) && partial.changeRequests.length) {
        merged.changeRequests = partial.changeRequests;
      }
      if (Array.isArray(partial.notifications) && partial.notifications.length) {
        merged.notifications = partial.notifications;
      }
      if (Object.keys(merged).length) {
        applyServerPayload(merged);
      }
    });
  }

  function computeRequisitionTotal(req) {
    return (req?.items || []).reduce((sum, item) => {
      const qty = Number(item.qty ?? 0);
      const cost = Number(item.est_unit_cost ?? item.cost ?? 0);
      return sum + qty * cost;
    }, 0);
  }

  /* --------------------------------------------------------------------------
   * Users & Signatures Registry (`leyeco_users_signatures`)
   * ----------------------------------------------------------------------- */
  function getProfiles() {
    const stored = readJson(STORAGE_KEYS.USERS_SIGNATURES, defaultUsersSignatures);
    const defaults = defaultUsersSignatures();
    let changed = false;
    Object.keys(defaults).forEach((k) => {
      if (!stored[k]) {
        stored[k] = defaults[k];
        changed = true;
      } else {
        if (!stored[k].gender && defaults[k].gender) {
          stored[k].gender = defaults[k].gender;
          changed = true;
        }
        if (
          (k === 'BAC Secretary' &&
            !stored[k].nameOverridden &&
            (String(stored[k].email || '').toLowerCase() === 'bac@leyeco.com' ||
              String(stored[k].fullName || '').trim().toLowerCase() === 'clarissa lim')) ||
          (k === 'BAC Member' &&
            !stored[k].nameOverridden &&
            String(stored[k].email || '').toLowerCase() === 'bacmember@leyeco.com') ||
          (k === 'BAC Member 2' &&
            !stored[k].nameOverridden &&
            String(stored[k].fullName || '').trim().toLowerCase() === 'engr. raul santos') ||
          (k === 'BAC Chairperson' &&
            !stored[k].nameOverridden &&
            String(stored[k].fullName || '').trim().toLowerCase().includes('sofia gomez'))
        ) {
          stored[k].fullName = defaults[k].fullName;
          stored[k].email = defaults[k].email;
          stored[k].role = defaults[k].role;
          stored[k].gender = defaults[k].gender;
          changed = true;
        }
      }
    });
    if (changed) writeJson(STORAGE_KEYS.USERS_SIGNATURES, stored);
    return stored;
  }

  function buildDefaultUserSignatures() {
    const map = {};
    const profiles = defaultUsersSignatures();
    Object.values(profiles).forEach((p) => {
      const em = String(p?.email || '').trim().toLowerCase();
      if (em && p.specimenSignature) {
        map[em] = {
          email: em,
          fullName: p.fullName,
          role: p.role,
          department: p.department,
          specimenSignature: p.specimenSignature,
          registeredAt: p.registeredAt || 'Dec 01, 2026, 08:00 AM',
          updatedAt: p.registeredAt || 'Dec 01, 2026, 08:00 AM',
        };
      }
    });
    map['juan@leyeco.com'] = {
      email: 'juan@leyeco.com',
      fullName: 'Juan Dela Cruz',
      role: 'Requestor',
      department: 'Engineering',
      specimenSignature: SAMPLE_SIGS.requestor,
      registeredAt: 'Dec 01, 2026, 08:05 AM',
      updatedAt: 'Dec 01, 2026, 08:05 AM',
    };
    return map;
  }

  function getUserSignatures() {
    const map = readJson(STORAGE_KEYS.USER_SIGNATURES, buildDefaultUserSignatures);
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      const defaults = buildDefaultUserSignatures();
      writeJson(STORAGE_KEYS.USER_SIGNATURES, defaults);
      return defaults;
    }
    let changed = false;
    [
      'bac@leyeco.com',
      'bacmember@leyeco.com',
      'warehousecheck@leyeco.com',
      'canvasing@leyeco.com',
      'canvassing@leyeco.com',
    ].forEach((deprecated) => {
      if (Object.prototype.hasOwnProperty.call(map, deprecated)) {
        delete map[deprecated];
        changed = true;
      }
    });
    const defaults = buildDefaultUserSignatures();
    ['bacmember1@leyeco.com', 'bacmember2@leyeco.com', 'bacmember3@leyeco.com', 'bacvicechair@leyeco.com', 'bacchair@leyeco.com', 'bacsec@leyeco.com'].forEach((em) => {
      if (!map[em] && defaults[em]) {
        map[em] = defaults[em];
        changed = true;
      } else if (
        em === 'bacchair@leyeco.com' &&
        map[em] &&
        String(map[em].fullName || '').toLowerCase().includes('sofia gomez')
      ) {
        map[em] = defaults[em];
        changed = true;
      }
    });
    if (changed) writeJson(STORAGE_KEYS.USER_SIGNATURES, map);
    return map;
  }

  function saveUserSignatures(map) {
    writeJson(STORAGE_KEYS.USER_SIGNATURES, map || {});
    return map || {};
  }

  function resolveSessionUserObj() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
      return raw && typeof raw === 'object' ? raw : null;
    } catch (e) {
      return null;
    }
  }

  function getCurrentUserSignatureState(roleKeyOverride = '') {
    const cur = resolveSessionUserObj();
    const email = String(cur?.email || '').trim().toLowerCase();
    const role = cur?.role || roleKeyOverride || '';
    const roleKey = roleKeyOverride || role || '';
    const profiles = getProfiles();
    const roleProfile = roleKey && profiles[roleKey] ? profiles[roleKey] : null;
    const userSigs = getUserSignatures();
    const userRec = email ? userSigs[email] : null;

    let specimenSignature = null;
    let registeredAt = null;

    if (email) {
      if (userRec && Object.prototype.hasOwnProperty.call(userRec, 'specimenSignature')) {
        specimenSignature = userRec.specimenSignature || null;
        registeredAt = userRec.registeredAt || null;
      } else if (
        roleProfile &&
        roleProfile.email &&
        String(roleProfile.email).trim().toLowerCase() === email &&
        !Object.prototype.hasOwnProperty.call(userSigs, email)
      ) {
        specimenSignature = roleProfile.specimenSignature || null;
        registeredAt = roleProfile.registeredAt || null;
      }
      if (
        roleProfile?.simulateFirstLogin &&
        (!roleProfile.email || String(roleProfile.email).trim().toLowerCase() === email)
      ) {
        specimenSignature = null;
      }
    } else if (roleProfile) {
      specimenSignature = !roleProfile.simulateFirstLogin ? roleProfile.specimenSignature || null : null;
      registeredAt = roleProfile.registeredAt || null;
    }

    return {
      email,
      fullName: userRec?.fullName || cur?.full_name || roleProfile?.fullName || role || 'Staff User',
      role: userRec?.role || role || roleProfile?.role || 'Staff',
      department: userRec?.department || cur?.department || roleProfile?.department || 'LEYECO III',
      roleKey,
      specimenSignature,
      hasSignature: Boolean(specimenSignature),
      registeredAt,
    };
  }

  function registerUserInitialSignature({
    email = '',
    fullName = '',
    role = '',
    department = '',
    roleKey = '',
    signatureDataUrl = '',
  } = {}) {
    if (!signatureDataUrl) return null;
    const normEmail = String(email || '').trim().toLowerCase();
    const resolvedRoleKey = roleKey || role || '';
    const resolvedName = fullName || resolvedRoleKey || 'Staff User';
    const resolvedRole = role || resolvedRoleKey || 'Staff';
    const resolvedDept = department || 'LEYECO III';
    const nowLabel = formatNow();

    const curSession = resolveSessionUserObj();
    const userSigRecord = {
      uid: curSession?.uid || '',
      email: normEmail || String(curSession?.email || '').trim().toLowerCase(),
      fullName: resolvedName,
      role: resolvedRole,
      roleKey: resolvedRoleKey || resolvedRole,
      department: resolvedDept,
      specimenSignature: signatureDataUrl,
      registeredAt: nowLabel,
      updatedAt: nowLabel,
    };
    if (normEmail) {
      const map = getUserSignatures();
      userSigRecord.registeredAt = map[normEmail]?.registeredAt || nowLabel;
      map[normEmail] = userSigRecord;
      saveUserSignatures(map);
    }

    const profiles = getProfiles();
    let updatedProfile = null;
    if (resolvedRoleKey && profiles[resolvedRoleKey]) {
      const rp = profiles[resolvedRoleKey];
      const rpEmail = String(rp.email || '').trim().toLowerCase();
      if (!rpEmail || !normEmail || rpEmail === normEmail || rp.simulateFirstLogin) {
        updatedProfile = saveProfile(
          resolvedRoleKey,
          {
            fullName: resolvedName,
            email: normEmail || rp.email || '',
            department: resolvedDept || rp.department,
            specimenSignature: signatureDataUrl,
            registeredAt: nowLabel,
            simulateFirstLogin: false,
          },
          { skipRemote: true }
        );
      }
    }

    const history = getSigHistory();
    history.forEach((item) => {
      const matchEmail = normEmail && item.email && String(item.email).toLowerCase() === normEmail;
      const matchRole = !normEmail && item.roleKey === resolvedRoleKey;
      if ((matchEmail || matchRole) && item.status === 'Active') {
        item.status = 'Archived';
      }
    });

    const newEntry = {
      id: Date.now(),
      roleKey: resolvedRoleKey || resolvedRole,
      email: normEmail,
      approverName: resolvedName,
      role: resolvedRole,
      department: resolvedDept,
      signatureDataUrl,
      status: 'Active',
      reason: 'Initial Account Security Signature Registration',
      timestamp: nowLabel,
    };
    history.unshift(newEntry);
    writeJson(STORAGE_KEYS.SIG_HISTORY, history);

    const regNotif = addNotification(
      {
        targetRole: 'Admin',
        title: 'Security Signature Registered',
        message: `${resolvedName} (${resolvedRole}) registered their official account signature.`,
        type: 'signature',
        ref: normEmail || resolvedRoleKey,
      },
      { skipRemote: true }
    );

    if (resolvedRoleKey) {
      apiPost('signatures.php', { action: 'register_initial', roleKey: resolvedRoleKey, signatureDataUrl });
    }
    pushCloud((sdk) => {
      const tasks = [
        sdk.saveUserSignature(userSigRecord),
        sdk.createSignatureHistory(newEntry),
        sdk.createNotification(regNotif),
      ];
      if (updatedProfile) {
        tasks.push(sdk.upsertApproverProfile(resolvedRoleKey, updatedProfile));
      }
      return Promise.all(tasks);
    });

    try {
      global.dispatchEvent(new CustomEvent('leyeco:signature-updated'));
    } catch (e) {
      // ignore
    }

    return getCurrentUserSignatureState(resolvedRoleKey);
  }

  function getAllRegisteredUserSignatures() {
    const baseProfiles = Object.values(getProfiles());
    const userMap = getUserSignatures();
    const seenEmails = new Set();

    const merged = baseProfiles.map((p) => {
      const em = String(p?.email || '').trim().toLowerCase();
      if (em) seenEmails.add(em);
      const uRec = em ? userMap[em] : null;
      if (uRec && uRec.specimenSignature && !p.simulateFirstLogin) {
        return Object.assign({}, p, {
          fullName: uRec.fullName || p.fullName,
          specimenSignature: uRec.specimenSignature,
          registeredAt: uRec.registeredAt || p.registeredAt,
        });
      }
      return p;
    });

    Object.values(userMap).forEach((uRec) => {
      const em = String(uRec?.email || '').trim().toLowerCase();
      if (!em || seenEmails.has(em)) return;
      seenEmails.add(em);
      merged.push({
        key: em,
        fullName: uRec.fullName || em,
        role: uRec.role || 'Staff',
        roleLabel: uRec.role || 'Staff',
        department: uRec.department || 'LEYECO III',
        email: em,
        specimenSignature: uRec.specimenSignature || null,
        registeredAt: uRec.registeredAt || 'Registered',
        simulateFirstLogin: false,
      });
    });

    return merged;
  }

  function getProfile(roleKey) {
    const profiles = getProfiles();
    if (!profiles[roleKey]) {
      profiles[roleKey] = {
        key: roleKey,
        fullName: roleKey,
        role: roleKey,
        roleLabel: roleKey,
        department: 'Administration',
        email: '',
        specimenSignature: null,
        registeredAt: null,
        simulateFirstLogin: false,
      };
      writeJson(STORAGE_KEYS.USERS_SIGNATURES, profiles);
    }

    const baseProfile = Object.assign({}, profiles[roleKey]);
    try {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
      if (current && current.role === roleKey) {
        if (current.full_name && !baseProfile.nameOverridden) {
          baseProfile.fullName = current.full_name;
        }
        if (current.gender === 'female' || current.gender === 'male') {
          baseProfile.gender = current.gender;
        }
        if (current.email) {
          baseProfile.email = current.email;
        }
      }
    } catch (e) {
      // ignore
    }

    return baseProfile;
  }

  function saveProfile(roleKey, updates, options = {}) {
    const profiles = getProfiles();
    profiles[roleKey] = Object.assign({}, getProfile(roleKey), updates);
    writeJson(STORAGE_KEYS.USERS_SIGNATURES, profiles);
    if (!options.skipRemote) {
      apiPost('signatures.php', { action: 'save_profile', roleKey, updates });
      pushCloud((sdk) => sdk.upsertApproverProfile(roleKey, profiles[roleKey]));
    }
    return profiles[roleKey];
  }

  function registerInitialSignature(roleKey, signatureDataUrl) {
    const profile = saveProfile(
      roleKey,
      {
        specimenSignature: signatureDataUrl,
        registeredAt: formatNow(),
        simulateFirstLogin: false,
      },
      { skipRemote: true }
    );

    const history = getSigHistory();
    history.forEach((item) => {
      if (item.roleKey === roleKey && item.status === 'Active') {
        item.status = 'Archived';
      }
    });
    const newEntry = {
      id: Date.now(),
      roleKey,
      approverName: profile.fullName,
      role: profile.role,
      department: profile.department,
      signatureDataUrl,
      status: 'Active',
      reason: 'Initial First-Login Signature Registration',
      timestamp: formatNow(),
    };
    history.unshift(newEntry);
    writeJson(STORAGE_KEYS.SIG_HISTORY, history);
    apiPost('signatures.php', { action: 'register_initial', roleKey, signatureDataUrl });
    pushCloud((sdk) =>
      Promise.all([
        sdk.upsertApproverProfile(roleKey, profile),
        sdk.createSignatureHistory(newEntry),
      ])
    );
    return profile;
  }

  /* --------------------------------------------------------------------------
   * Requisitions CRUD (`leyeco_requisitions`)
   * ----------------------------------------------------------------------- */
  function parseRfSortKey(req) {
    const raw = String(req?.rf_control_no || '').trim();
    const match = raw.match(/(\d{4})-(\d+)/);
    return {
      year: match ? Number(match[1]) || 0 : 0,
      seq: match ? Number(match[2]) || 0 : 0,
      id: Number(req?.id) || 0,
      raw,
    };
  }

  function sortRequisitionsNewestFirst(list) {
    if (!Array.isArray(list)) return [];
    return [...list].sort((a, b) => {
      const ka = parseRfSortKey(a);
      const kb = parseRfSortKey(b);
      if (kb.year !== ka.year) return kb.year - ka.year;
      if (kb.seq !== ka.seq) return kb.seq - ka.seq;
      if (kb.id !== ka.id) return kb.id - ka.id;
      return kb.raw.localeCompare(ka.raw);
    });
  }

  function getRequisitions() {
    const list = readJson(STORAGE_KEYS.REQUISITIONS, defaultRequisitions);
    if (!serverHydrated) {
      const defaults = defaultRequisitions();
      const has106 = list.some((r) => Number(r.id) === 106 || r.rf_control_no === 'RF-2026-006');
      if (!has106) {
        const seed106 = defaults.find((r) => Number(r.id) === 106);
        if (seed106) list.push(seed106);
      }
      const has120 = list.some((r) => Number(r.id) === 120 || r.rf_control_no === 'RF-2026-020');
      if (!has120) {
        const seed120 = defaults.find((r) => Number(r.id) === 120);
        if (seed120) list.push(seed120);
      }
    }
    const sorted = sortRequisitionsNewestFirst(list);
    if (
      sorted.length !== list.length ||
      sorted.some((item, idx) => item !== list[idx])
    ) {
      writeJson(STORAGE_KEYS.REQUISITIONS, sorted);
    }
    return sorted;
  }

  function saveRequisitions(list) {
    writeJson(STORAGE_KEYS.REQUISITIONS, sortRequisitionsNewestFirst(list));
  }

  function getRequisitionById(id) {
    return getRequisitions().find((r) => Number(r.id) === Number(id)) || null;
  }

  function createRequisition({
    requestorName,
    department,
    purpose,
    items,
    signatureDataUrl,
    submittedByRole = null,
  }) {
    const list = getRequisitions();
    const year = new Date().getFullYear();
    const maxSeqForYear = list.reduce((maxSeq, r) => {
      const key = parseRfSortKey(r);
      return key.year === year ? Math.max(maxSeq, key.seq) : maxSeq;
    }, 0);
    const nextSeq = Math.max(list.length, maxSeqForYear) + 1;
    const rfControlNo = `RF-${year}-${String(nextSeq).padStart(3, '0')}`;
    const nowText = formatNow();

    const profiles = getProfiles();
    const cleanItems = (items || []).map((item) => ({
      qty: Number(item.qty || 1),
      unit: (item.unit || '').trim(),
      description: (item.description || item.desc || '').trim(),
      est_unit_cost: Number(item.est_unit_cost ?? item.cost ?? 0),
      warehouse_inventory: (item.warehouse_inventory || '').trim(),
      balance_for_purchase: (item.balance_for_purchase || '').trim(),
      remarks: (item.remarks || '').trim(),
    }));

    let currentUser = null;
    try {
      currentUser =
        JSON.parse(localStorage.getItem('leyeco_current_user_v1') || 'null') ||
        JSON.parse(localStorage.getItem('leyeco_current_user') || 'null');
    } catch (e) {
      currentUser = null;
    }

    const fbAuthUser = global.LeyecoFirebaseSDK?.getAuthUser?.() || null;

    const newReq = {
      id: Date.now(),
      rf_control_no: rfControlNo,
      date: formatDateOnly(),
      department,
      requestor: requestorName,
      requestor_email: currentUser?.email || fbAuthUser?.email || '',
      created_by_id: currentUser?.id || null,
      ownerUid: currentUser?.uid || fbAuthUser?.uid || '',
      submitted_by_role: submittedByRole || null,
      purpose,
      current_stage: 'Department Head',
      status: 'Pending Approval',
      items: cleanItems,
      signatories: createEmptySignatories({
        requested_by: {
          name: requestorName,
          signature_data_url: signatureDataUrl,
          signed_at: nowText,
          status: 'signed',
        },
        recommending_approval: {
          name: profiles['Department Head']?.fullName || 'Engr. Roberto Mendoza',
        },
        inventory_checked: {
          name: profiles['Warehouse Section Head']?.fullName || 'Ramonito Villanueva',
        },
        budget_approved: {
          name: profiles['Budget Officer']?.fullName || 'Elena Bautista',
        },
        checked_by: {
          name: profiles['Auditor']?.fullName || 'Atty. Marco Navarro',
        },
        approved_by: {
          name: profiles['General Manager']?.fullName || 'Dir. Arturo Villanueva',
        },
      }),
      approval_history: [
        {
          approverName: requestorName,
          role: 'Requestor',
          slotKey: 'requested_by',
          action: 'Submitted & Signed',
          remarks: 'Requisition submitted via FM-PUR-05.',
          timestamp: nowText,
          signatureDataUrl,
        },
      ],
    };

    list.unshift(newReq);
    saveRequisitions(list);
    saveCanvassPoDraft(rfControlNo, {
      poNo: suggestNextPoNo(),
      poAutoAssigned: true,
      date: newReq.date,
    });
    saveBacAbstractDraft(rfControlNo, {
      abstractNo: suggestNextAbstractNo(),
      canvassProposalNo: suggestNextCanvassProposalNo(),
      rfDate: newReq.date,
    });
    const createdNotif = addNotification(
      {
        targetRole: 'Department Head',
        title: `New Requisition ${rfControlNo}`,
        message: `${requestorName} (${department}) submitted FM-PUR-05 awaiting Department Head signature.`,
        type: 'requisition',
        ref: rfControlNo,
      },
      { skipRemote: true, stage: 'Department Head' }
    );
    const submitActorNotif = addNotification(
      {
        targetRole: submittedByRole || 'Requestor',
        targetUid: newReq.ownerUid || '',
        title: `${rfControlNo} Submitted`,
        message: `${rfControlNo} submitted on FM-PUR-05 and forwarded to Department Head for approval.`,
        type: 'signature',
        ref: rfControlNo,
      },
      {
        skipRemote: true,
        extraEmails: newReq.requestor_email ? [newReq.requestor_email] : [],
        stage: 'Department Head',
      }
    );
    apiPost('requisitions.php', {
      action: 'create',
      requestorName,
      department,
      purpose,
      items: cleanItems,
      signatureDataUrl,
      submittedByRole,
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(newReq, 'create'),
        sdk.createNotification(createdNotif),
        sdk.createNotification(submitActorNotif),
      ])
    );
    return newReq;
  }

  function approveAndSignRequisition({ reqId, roleKey, signatureDataUrl, remarks, updatedItems }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const profile = getProfile(roleKey);
    const slotKey = ROLE_TO_SLOT[roleKey];
    const nowText = formatNow();
    const isFinal = roleKey === 'General Manager';
    const nextStageIdx = STAGE_FLOW.indexOf(roleKey) + 1;
    const nextStage = STAGE_FLOW[nextStageIdx] || 'BAC Canvassing';

    if (Array.isArray(updatedItems) && updatedItems.length === req.items.length) {
      req.items = req.items.map((item, idx) =>
        Object.assign({}, item, {
          warehouse_inventory: updatedItems[idx].warehouse_inventory ?? item.warehouse_inventory,
          balance_for_purchase: updatedItems[idx].balance_for_purchase ?? item.balance_for_purchase,
          remarks: updatedItems[idx].remarks ?? item.remarks,
        })
      );
    }

    if (!req.signatories) req.signatories = createEmptySignatories();
    if (slotKey && req.signatories[slotKey]) {
      req.signatories[slotKey] = Object.assign({}, req.signatories[slotKey], {
        name: profile.fullName,
        signature_data_url: signatureDataUrl,
        signed_at: nowText,
        status: 'signed',
      });
    }

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: profile.fullName,
      role: roleKey,
      slotKey,
      action: isFinal ? 'Final Approved' : 'Approved',
      remarks:
        (remarks || '').trim() ||
        (isFinal ? 'Final internal approval granted.' : `Signed and forwarded to ${nextStage}.`),
      timestamp: nowText,
      signatureDataUrl,
    });

    req.current_stage = nextStage;
    if (isFinal) {
      req.status = 'Approved';
    }

    saveRequisitions(list);
    const displayNextStage = nextStage === 'Warehouse Section Head' ? 'Warehouse Head' : nextStage;
    const displayActorRole = roleKey === 'Warehouse Section Head' ? 'Warehouse Head' : roleKey;
    const actorUid = global.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || '';
    const notifStage = addNotification(
      {
        targetRole: nextStage,
        title: isFinal ? `${req.rf_control_no} Approved by GM` : `${req.rf_control_no} Signed (${displayActorRole})`,
        message: isFinal
          ? `${profile.fullName} signed Final Approval for ${req.rf_control_no}. Ready for BAC Canvassing.`
          : `${profile.fullName} (${displayActorRole}) signed ${req.rf_control_no}. Forwarded to ${displayNextStage}.`,
        type: 'signature',
        ref: req.rf_control_no,
      },
      { skipRemote: true, stage: displayNextStage }
    );
    const notifReq = addNotification(
      {
        targetRole: 'Requestor',
        targetUid: req.ownerUid || '',
        title: isFinal ? `${req.rf_control_no} Ready for BAC` : `${req.rf_control_no} Signed by ${displayActorRole}`,
        message: isFinal
          ? `Your requisition ${req.rf_control_no} received General Manager final signature.`
          : `Your requisition ${req.rf_control_no} was approved by ${profile.fullName} (${displayActorRole}) and forwarded to ${displayNextStage}.`,
        type: 'signature',
        ref: req.rf_control_no,
      },
      {
        skipRemote: true,
        extraEmails: req.requestor_email ? [req.requestor_email] : [],
        stage: displayNextStage,
      }
    );
    const notifActor = addNotification(
      {
        targetRole: roleKey,
        targetUid: actorUid,
        title: isFinal ? `${req.rf_control_no} Final Approved` : `${req.rf_control_no} Signed & Forwarded`,
        message: `${req.rf_control_no} signed on FM-PUR-05 and forwarded to ${displayNextStage}! Your signature now appears above your name on the form.`,
        type: 'signature',
        ref: req.rf_control_no,
      },
      { skipRemote: true, stage: displayNextStage }
    );
    apiPost('requisitions.php', {
      action: 'approve',
      reqId: req.id,
      controlNo: req.rf_control_no,
      roleKey,
      signatureDataUrl,
      remarks,
      updatedItems,
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(req, 'approve'),
        sdk.createNotification(notifStage),
        sdk.createNotification(notifReq),
        sdk.createNotification(notifActor),
      ])
    );
    return req;
  }

  function disapproveRequisition({ reqId, roleKey, remarks }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const profile = getProfile(roleKey);
    const slotKey = ROLE_TO_SLOT[roleKey];
    const nowText = formatNow();

    if (!req.signatories) req.signatories = createEmptySignatories();
    if (slotKey && req.signatories[slotKey]) {
      req.signatories[slotKey] = Object.assign({}, req.signatories[slotKey], {
        name: profile.fullName,
        signature_data_url: null,
        signed_at: nowText,
        status: 'disapproved',
      });
    }

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: profile.fullName,
      role: roleKey,
      slotKey,
      action: 'Disapproved & Returned',
      remarks: (remarks || '').trim(),
      timestamp: nowText,
      signatureDataUrl: null,
    });

    req.status = 'Returned';
    req.current_stage = 'Returned to Requestor';

    saveRequisitions(list);
    const displayActorRole = roleKey === 'Warehouse Section Head' ? 'Warehouse Head' : roleKey;
    const actorUid = global.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || '';
    const retNotif = addNotification(
      {
        targetRole: 'Requestor',
        targetUid: req.ownerUid || '',
        title: `${req.rf_control_no} Disapproved / Returned`,
        message: `${profile.fullName} (${displayActorRole}) returned ${req.rf_control_no}${remarks ? `: ${remarks}` : '.'}`,
        type: 'warning',
        ref: req.rf_control_no,
      },
      {
        skipRemote: true,
        extraEmails: req.requestor_email ? [req.requestor_email] : [],
        stage: 'Returned to Requestor',
      }
    );
    const retActorNotif = addNotification(
      {
        targetRole: roleKey,
        targetUid: actorUid,
        title: `${req.rf_control_no} Returned to Requestor`,
        message: `${req.rf_control_no} disapproved and returned to Requestor${remarks ? `: ${remarks}` : '.'}`,
        type: 'warning',
        ref: req.rf_control_no,
      },
      { skipRemote: true, stage: 'Returned to Requestor' }
    );
    apiPost('requisitions.php', {
      action: 'disapprove',
      reqId: req.id,
      controlNo: req.rf_control_no,
      roleKey,
      remarks,
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(req, 'disapprove'),
        sdk.createNotification(retNotif),
        sdk.createNotification(retActorNotif),
      ])
    );
    return req;
  }

  function resubmitRequisition({ reqId, requestorName, department, purpose, items, signatureDataUrl }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const nowText = formatNow();
    const profiles = getProfiles();
    const cleanItems = (items || []).map((item) => ({
      qty: Number(item.qty || 1),
      unit: (item.unit || '').trim(),
      description: (item.description || item.desc || '').trim(),
      est_unit_cost: Number(item.est_unit_cost ?? item.cost ?? 0),
      warehouse_inventory: '',
      balance_for_purchase: '',
      remarks: (item.remarks || '').trim(),
    }));

    req.date = formatDateOnly();
    req.requestor = requestorName || req.requestor;
    req.department = department || req.department;
    req.purpose = purpose;
    req.items = cleanItems;
    req.current_stage = 'Department Head';
    req.status = 'Pending Approval';
    req.signatories = createEmptySignatories({
      requested_by: {
        name: req.requestor,
        signature_data_url: signatureDataUrl,
        signed_at: nowText,
        status: 'signed',
      },
      recommending_approval: {
        name: profiles['Department Head']?.fullName || 'Engr. Roberto Mendoza',
      },
      inventory_checked: {
        name: profiles['Warehouse Section Head']?.fullName || 'Ramonito Villanueva',
      },
      budget_approved: {
        name: profiles['Budget Officer']?.fullName || 'Elena Bautista',
      },
      checked_by: {
        name: profiles['Auditor']?.fullName || 'Atty. Marco Navarro',
      },
      approved_by: {
        name: profiles['General Manager']?.fullName || 'Dir. Arturo Villanueva',
      },
    });

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: req.requestor,
      role: 'Requestor',
      slotKey: 'requested_by',
      action: 'Revised & Resubmitted',
      remarks: 'Updated items/purpose and re-signed FM-PUR-05 for Department Head review.',
      timestamp: nowText,
      signatureDataUrl,
    });

    saveRequisitions(list);
    const resubNotif = addNotification(
      {
        targetRole: 'Department Head',
        title: `Resubmitted Requisition ${req.rf_control_no}`,
        message: `${req.requestor} (${req.department}) revised and resubmitted ${req.rf_control_no} for Department Head approval.`,
        type: 'requisition',
        ref: req.rf_control_no,
      },
      { skipRemote: true }
    );
    apiPost('requisitions.php', {
      action: 'resubmit',
      reqId: req.id,
      controlNo: req.rf_control_no,
      requestorName: req.requestor,
      department: req.department,
      purpose,
      items: cleanItems,
      signatureDataUrl,
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(req, 'resubmit'),
        sdk.createNotification(resubNotif),
      ])
    );
    return req;
  }

  function cancelRequisition({ reqId, remarks = 'Withdrawn / cancelled by requestor.' }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const nowText = formatNow();
    req.status = 'Cancelled';
    req.current_stage = 'Cancelled by Requestor';
    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: req.requestor,
      role: 'Requestor',
      slotKey: null,
      action: 'Cancelled / Withdrawn',
      remarks: (remarks || '').trim() || 'Withdrawn / cancelled by requestor.',
      timestamp: nowText,
      signatureDataUrl: null,
    });

    saveRequisitions(list);
    apiPost('requisitions.php', {
      action: 'cancel',
      reqId: req.id,
      controlNo: req.rf_control_no,
      remarks: (remarks || '').trim(),
    });
    pushCloud((sdk) => sdk.saveRequisition(req, 'cancel'));
    return req;
  }

  /* --------------------------------------------------------------------------
   * Change Requests & Signature Audit History
   * ----------------------------------------------------------------------- */
  function getChangeRequests() {
    return readJson(STORAGE_KEYS.CHANGE_REQUESTS, defaultChangeRequests);
  }

  function submitChangeRequest({ roleKey, approverName, department, proposedName, reason, proposedSignature }) {
    const profile = getProfile(roleKey);
    const userState = getCurrentUserSignatureState(roleKey);
    const cur = resolveSessionUserObj();
    const ownerEmail = String(cur?.email || userState.email || profile.email || '').trim().toLowerCase();
    const list = getChangeRequests();
    const request = {
      id: Date.now(),
      ownerUid: cur?.uid || undefined,
      roleKey,
      ownerEmail,
      approverName: approverName || userState.fullName || profile.fullName,
      role: userState.role || profile.role || roleKey,
      department: department || userState.department || profile.department,
      currentSignature: userState.specimenSignature || profile.specimenSignature || null,
      proposedName: (proposedName || '').trim(),
      proposedSignature,
      reason: reason.trim(),
      status: 'pending',
      submittedAt: formatNow(),
      reviewedAt: null,
    };
    list.unshift(request);
    writeJson(STORAGE_KEYS.CHANGE_REQUESTS, list);
    const sigNotif = addNotification(
      {
        targetRole: 'Admin',
        title: 'Signature Change Request',
        message: `${request.approverName} (${String(request.role || '').replace(/\bWarehouse Section Head\b/gi, 'Warehouse Head')}) requested a signature/name update.`,
        type: 'signature',
        ref: String(request.id),
      },
      { skipRemote: true }
    );
    apiPost('signatures.php', {
      action: 'submit_change',
      roleKey,
      approverName: request.approverName,
      department: request.department,
      proposedName: request.proposedName,
      reason: request.reason,
      proposedSignature,
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.createSignatureChangeRequest(request),
        sdk.createNotification(sigNotif),
      ])
    );
    return request;
  }

  function reviewChangeRequest(requestId, decision) {
    const list = getChangeRequests();
    const idx = list.findIndex((r) => r.id === requestId);
    if (idx === -1) return null;

    const req = list[idx];
    req.status = decision === 'approve' ? 'approved' : 'rejected';
    req.reviewedAt = formatNow();
    writeJson(STORAGE_KEYS.CHANGE_REQUESTS, list);

    let updatedProfile = null;
    let updatedUserSigRecord = null;
    let newHistEntry = null;
    if (decision === 'approve') {
      const profile = getProfile(req.roleKey);
      const history = getSigHistory();

      history.forEach((h) => {
        if (h.roleKey === req.roleKey && h.status === 'Active') {
          h.status = 'Archived';
        }
      });

      const nextName = req.proposedName ? req.proposedName : (req.approverName || profile.fullName);
      const userMap = getUserSignatures();
      const matchedByUid = req.ownerUid
        ? Object.values(userMap).find((u) => u && u.uid && String(u.uid) === String(req.ownerUid))
        : null;
      const reqEmail = String(req.ownerEmail || matchedByUid?.email || profile.email || '').trim().toLowerCase();
      if (reqEmail || req.ownerUid) {
        updatedUserSigRecord = {
          uid: req.ownerUid || (reqEmail && userMap[reqEmail]?.uid) || '',
          email: reqEmail || matchedByUid?.email || '',
          fullName: nextName,
          role: req.role || profile.role,
          roleKey: req.roleKey || req.role || profile.role,
          department: req.department || profile.department,
          specimenSignature: req.proposedSignature,
          registeredAt: (reqEmail && userMap[reqEmail]?.registeredAt) || matchedByUid?.registeredAt || formatNow(),
          updatedAt: formatNow(),
        };
        if (reqEmail) {
          userMap[reqEmail] = updatedUserSigRecord;
          saveUserSignatures(userMap);
        }
      }
      updatedProfile = saveProfile(
        req.roleKey,
        {
          fullName: nextName,
          nameOverridden: Boolean(req.proposedName),
          specimenSignature: req.proposedSignature,
          registeredAt: formatNow(),
          simulateFirstLogin: false,
        },
        { skipRemote: true }
      );

      newHistEntry = {
        id: Date.now() + 1,
        ownerUid: req.ownerUid || undefined,
        email: reqEmail || undefined,
        roleKey: req.roleKey,
        approverName: nextName,
        role: req.role || profile.role,
        department: req.department || profile.department,
        signatureDataUrl: req.proposedSignature,
        status: 'Active',
        reason: `Admin Approved Change Request: ${req.reason}`,
        timestamp: formatNow(),
      };
      history.unshift(newHistEntry);
      writeJson(STORAGE_KEYS.SIG_HISTORY, history);
    }

    const revNotif = addNotification(
      {
        targetRole: req.roleKey,
        title: `Signature Request ${decision === 'approve' ? 'Approved' : 'Rejected'}`,
        message:
          decision === 'approve'
            ? `Administrator approved your signature change request.`
            : `Administrator rejected your signature change request.`,
        type: decision === 'approve' ? 'signature' : 'warning',
        ref: String(req.id),
      },
      { skipRemote: true }
    );

    apiPost('signatures.php', {
      action: 'review_change',
      requestId,
      decision,
    });

    pushCloud((sdk) => {
      const tasks = [
        sdk.reviewSignatureChangeRequest(req.id, req.status, req.reviewedAt),
        sdk.createNotification(revNotif),
      ];
      if (updatedProfile) {
        tasks.push(sdk.upsertApproverProfile(req.roleKey, Object.assign({ __actorRole: 'Admin' }, updatedProfile)));
      }
      if (updatedUserSigRecord && (req.ownerUid || updatedUserSigRecord.uid)) {
        tasks.push(
          sdk.saveUserSignature(updatedUserSigRecord, {
            targetUid: req.ownerUid || updatedUserSigRecord.uid,
          })
        );
      }
      if (newHistEntry) {
        tasks.push(sdk.createSignatureHistory(newHistEntry));
      }
      return Promise.all(tasks);
    });

    return req;
  }

  function getSigHistory() {
    return readJson(STORAGE_KEYS.SIG_HISTORY, defaultSigHistory);
  }

  /* --------------------------------------------------------------------------
   * Notifications (`leyeco_notifications_v1`)
   * ----------------------------------------------------------------------- */
  function defaultNotifications() {
    return [
      {
        id: 9001,
        targetRole: 'Department Head',
        title: 'Pending Signature: RF-2026-001',
        message: 'Engr. Carlo Reyes submitted RF-2026-001 (Engineering) for your Recommending Approval signature.',
        type: 'signature',
        ref: 'RF-2026-001',
        timestamp: 'Dec 07, 2026, 09:15 AM',
        read: false,
      },
      {
        id: 9002,
        targetRole: 'General Manager',
        title: 'Final Sign-Off Required: RF-2026-005',
        message: 'Auditor Atty. Marco Navarro signed RF-2026-005. Ready for General Manager final signature.',
        type: 'signature',
        ref: 'RF-2026-005',
        timestamp: 'Dec 05, 2026, 03:40 PM',
        read: false,
      },
      {
        id: 9003,
        targetRole: 'Admin',
        title: 'Signature Change Request Pending',
        message: 'Elena Bautista (Budget Officer) submitted a signature update request.',
        type: 'signature',
        ref: '1',
        timestamp: 'Dec 07, 2026, 04:30 PM',
        read: false,
      },
      {
        id: 9004,
        targetRole: 'BAC Secretary',
        title: 'Ready for Canvassing: RF-2026-006',
        message: 'RF-2026-006 (Feeder 2 hardware) was approved by the General Manager. Collect supplier quotations.',
        type: 'aoc',
        ref: 'RF-2026-006',
        timestamp: 'Dec 03, 2026, 11:10 AM',
        read: false,
      },
      {
        id: 9005,
        targetRole: 'Purchaser',
        title: 'AOC Ready for PO: RF-2026-007',
        message: 'AOC for RF-2026-007 received 4/4 BAC committee signatures. Ready to issue Purchase Order.',
        type: 'aoc',
        ref: 'RF-2026-007',
        timestamp: 'Dec 06, 2026, 02:15 PM',
        read: false,
      },
      {
        id: 9006,
        targetRole: 'Warehouse Head',
        title: 'Incoming Delivery: PO-2026-001',
        message: 'PO-2026-001 issued to Eastern Visayas Office Mart (Finance billing supplies). Ready for Log Deliveries.',
        type: 'delivery',
        ref: 'PO-2026-001',
        timestamp: 'Dec 06, 2026, 04:00 PM',
        read: false,
      },
      {
        id: 9007,
        targetRole: 'Warehouse Head',
        title: 'Delivery Completed: PO-2025-089',
        message: 'PO-2025-089 (RF-2025-089) was verified against PO and moved to Completed Archive.',
        type: 'delivery',
        ref: 'PO-2025-089',
        timestamp: 'Nov 28, 2026, 03:20 PM',
        read: true,
        readAt: 'Nov 28, 2026, 03:25 PM',
      },
      {
        id: 9008,
        targetRole: 'Purchaser',
        title: 'PO Issued: PO-2026-001',
        message: 'PO-2026-001 (RF-2026-000) generated for Eastern Visayas Office Mart and forwarded to Warehouse.',
        type: 'delivery',
        ref: 'PO-2026-001',
        timestamp: 'Dec 06, 2026, 04:00 PM',
        read: true,
        readAt: 'Dec 06, 2026, 04:05 PM',
      },
      {
        id: 9009,
        targetRole: 'BAC Secretary',
        title: 'AOC Finalized: RF-2026-007',
        message: 'All 4/4 BAC committee signatures completed on RF-2026-007. Ready for Procurement PO.',
        type: 'aoc',
        ref: 'RF-2026-007',
        timestamp: 'Dec 06, 2026, 02:15 PM',
        read: true,
        readAt: 'Dec 06, 2026, 02:20 PM',
      },
      {
        id: 9010,
        targetRole: 'Requestor',
        title: 'RF-2026-006 Ready for BAC',
        message: 'Your requisition RF-2026-006 received General Manager final approval signature.',
        type: 'signature',
        ref: 'RF-2026-006',
        timestamp: 'Dec 03, 2026, 11:10 AM',
        read: true,
        readAt: 'Dec 03, 2026, 11:30 AM',
      },
    ];
  }

  function addNotification(
    { targetRole = 'All', targetUid = '', title, message, type = 'info', ref = '' },
    options = {}
  ) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const entry = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      targetRole,
      targetUid: String(targetUid || ''),
      title,
      message,
      type,
      ref,
      timestamp: formatNow(),
      read: false,
    };
    list.unshift(entry);
    writeJson(STORAGE_KEYS.NOTIFICATIONS, list.slice(0, 50));
    global.LeyecoUserPopover?.refreshNotifications?.();
    if (!options.skipEmail && global.LeyecoUserPopover?.sendEmailNotification) {
      global.LeyecoUserPopover.sendEmailNotification({
        targetRoles: [targetRole],
        to: options.extraEmails || [],
        title,
        message,
        ref,
        stage: options.stage || targetRole,
      });
    }
    if (!options.skipRemote) {
      apiPost('notifications.php', { action: 'add', targetRole, title, message, type, ref });
      pushCloud((sdk) => sdk.createNotification(entry));
    }
    return entry;
  }

  function matchesRoleFilter(notification, roleFilter) {
    if (!roleFilter) return true;
    const norm = String(roleFilter).toLowerCase();
    const t = String(notification.targetRole || 'All').toLowerCase();
    if (t === 'all') return true;
    if (t === norm) return true;
    if (norm.includes('bac') && t.includes('bac')) return true;
    if (
      (norm === 'warehouse section head' || norm === 'warehouse head') &&
      (t === 'warehouse section head' || t === 'warehouse head')
    ) {
      return true;
    }
    if (
      (norm === 'auditor' || norm === 'internal auditor') &&
      (t === 'auditor' || t === 'internal auditor')
    ) {
      return true;
    }
    return false;
  }

  function getNotifications(roleFilter = null) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    return list.filter((n) => matchesRoleFilter(n, roleFilter));
  }

  function markNotificationRead(id) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const hit = list.find((n) => Number(n.id) === Number(id));
    if (hit) {
      hit.read = true;
      if (!hit.readAt) hit.readAt = formatNow();
      writeJson(STORAGE_KEYS.NOTIFICATIONS, list);
      apiPost('notifications.php', { action: 'mark_read', id: Number(id) });
      pushCloud((sdk) => sdk.markNotificationRead(Number(id), hit.readAt));
    }
    return list;
  }

  function markAllNotificationsRead(roleFilter = null) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const nowText = formatNow();
    const updatedIds = [];
    list.forEach((n) => {
      if (matchesRoleFilter(n, roleFilter) && !n.read) {
        n.read = true;
        n.readAt = nowText;
        updatedIds.push(Number(n.id));
      }
    });
    writeJson(STORAGE_KEYS.NOTIFICATIONS, list);
    apiPost('notifications.php', { action: 'mark_all_read', roleFilter });
    if (updatedIds.length) {
      pushCloud((sdk) => Promise.all(updatedIds.map((nid) => sdk.markNotificationRead(nid, nowText))));
    }
    return list;
  }

  function clearReadNotifications(roleFilter = null) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const removedIds = [];
    const filtered = list.filter((n) => {
      if (!n.read) return true;
      const shouldRemove = matchesRoleFilter(n, roleFilter);
      if (shouldRemove) removedIds.push(Number(n.id));
      return !shouldRemove;
    });
    writeJson(STORAGE_KEYS.NOTIFICATIONS, filtered);
    apiPost('notifications.php', { action: 'clear_read', roleFilter });
    if (removedIds.length) {
      pushCloud((sdk) => Promise.all(removedIds.map((nid) => sdk.deleteNotification(nid))));
    }
    return filtered;
  }

  /* --------------------------------------------------------------------------
   * BAC Canvassing & Abstract of Canvass (AOC) (`leyeco_aocs_v1`)
   * ----------------------------------------------------------------------- */
  function defaultAocs() {
    return [
      {
        reqNo: 'RF-2026-006',
        reqId: 106,
        department: 'Engineering',
        requestor: 'Juan Dela Cruz',
        purpose: 'Feeder 2 pole line hardware & primary distribution conductor expansion',
        status: 'For Committee Approval',
        returnRemarks: '',
        requiredSignatures: 4,
        suppliers: [
          {
            id: 4001,
            name: 'Leyte Power Supply Co.',
            contact: 'Real St., Tacloban City • (053) 321-4410',
            terms: '30 days price validity • Net 30',
          },
          {
            id: 4002,
            name: 'Tacloban Electrical Depot',
            contact: 'Marasbaras, Tacloban City • 0917-445-8890',
            terms: '15 days price validity • Net 15',
          },
        ],
        signatures: [
          {
            roleKey: 'BAC Secretary',
            slotRole: 'BAC Secretary / TWG',
            signerName: 'Engr. Thomas John C. Bureres',
            signatureDataUrl: SAMPLE_SIGS.bacSec,
            signedAt: 'Dec 04, 2026, 10:00 AM',
          },
        ],
        quotations: [
          {
            id: 5001,
            itemIndex: 0,
            itemDesc: 'ACSR Conductor Wire #2 AWG',
            qty: 120,
            unit: 'meter',
            supplier: 'Leyte Power Supply Co.',
            brand: 'Phelps Dodge',
            unitPrice: 92,
            terms: '30 days price validity • Net 30',
            isWinner: true,
          },
          {
            id: 5002,
            itemIndex: 0,
            itemDesc: 'ACSR Conductor Wire #2 AWG',
            qty: 120,
            unit: 'meter',
            supplier: 'Tacloban Electrical Depot',
            brand: 'Standard Spec',
            unitPrice: 98,
            terms: '15 days price validity • Net 15',
            isWinner: false,
          },
          {
            id: 5003,
            itemIndex: 1,
            itemDesc: 'Suspension Clamp Heavy Duty Aluminum',
            qty: 20,
            unit: 'pc',
            supplier: 'Leyte Power Supply Co.',
            brand: 'MacLean Power',
            unitPrice: 235,
            terms: '30 days price validity • Net 30',
            isWinner: true,
          },
          {
            id: 5006,
            itemIndex: 1,
            itemDesc: 'Suspension Clamp Heavy Duty Aluminum',
            qty: 20,
            unit: 'pc',
            supplier: 'Tacloban Electrical Depot',
            brand: 'Local Foundry',
            unitPrice: 260,
            terms: '15 days price validity • Net 15',
            isWinner: false,
          },
        ],
        history: [
          {
            action: 'Submitted for Committee Approval',
            actor: 'Engr. Thomas John C. Bureres (BAC Secretary)',
            remarks: '2 supplier quotations encoded and compared.',
            timestamp: 'Dec 04, 2026, 10:00 AM',
          },
        ],
        updatedAt: 'Dec 04, 2026, 10:00 AM',
      },
      {
        reqNo: 'RF-2025-098',
        reqId: 98,
        department: 'IT',
        requestor: 'Kristine Salgado',
        purpose: 'Field metering tablets & portable thermal printer kit',
        status: 'Finalized / Ready for Procurement (PO)',
        returnRemarks: '',
        requiredSignatures: 4,
        suppliers: [
          {
            id: 4003,
            name: 'Visayas Tech Solutions Inc.',
            contact: 'Palo, Leyte • (053) 323-9001',
            terms: '30 days validity • Net 15',
          },
          {
            id: 4004,
            name: 'Ormoc Digital Hub',
            contact: 'Ormoc City • 0918-776-3321',
            terms: '20 days validity • Check',
          },
        ],
        signatures: [
          { roleKey: 'BAC Secretary', slotRole: 'BAC Secretary / TWG', signerName: 'Engr. Thomas John C. Bureres', signatureDataUrl: SAMPLE_SIGS.bacSec, signedAt: 'Dec 05, 2026, 09:00 AM' },
          { roleKey: 'BAC Member', slotRole: 'BAC Committee Member 1', signerName: 'ABDON B. BRIT JR., MPM', signatureDataUrl: SAMPLE_SIGS.bacMem1, signedAt: 'Dec 05, 2026, 11:30 AM' },
          { roleKey: 'BAC Member 2', slotRole: 'BAC Committee Member 2', signerName: 'FILOMENO TABADA JR.', signatureDataUrl: SAMPLE_SIGS.bacMem2, signedAt: 'Dec 06, 2026, 09:45 AM' },
          { roleKey: 'BAC Chairperson', slotRole: 'BAC Chairperson', signerName: 'ENGR. DENNIS J. GASPANG', signatureDataUrl: SAMPLE_SIGS.bacChair, signedAt: 'Dec 06, 2026, 02:15 PM' },
        ],
        quotations: [
          {
            id: 5004,
            itemIndex: 0,
            itemDesc: 'Rugged Meter Reading Tablet 10"',
            qty: 6,
            unit: 'unit',
            supplier: 'Visayas Tech Solutions Inc.',
            brand: 'Samsung Galaxy Tab Active',
            unitPrice: 21500,
            terms: '30 days validity • Net 15',
            isWinner: true,
          },
          {
            id: 5005,
            itemIndex: 0,
            itemDesc: 'Rugged Meter Reading Tablet 10"',
            qty: 6,
            unit: 'unit',
            supplier: 'Ormoc Digital Hub',
            brand: 'Lenovo Tab M10',
            unitPrice: 22900,
            terms: '20 days validity • Check',
            isWinner: false,
          },
        ],
        history: [
          {
            action: 'Finalized / Ready for Procurement (PO)',
            actor: 'ENGR. DENNIS J. GASPANG (BAC Chairperson)',
            remarks: 'All 4 committee signatures completed.',
            timestamp: 'Dec 06, 2026, 02:15 PM',
          },
        ],
        updatedAt: 'Dec 06, 2026, 02:15 PM',
      },
    ];
  }

  function normalizeAocRecord(aoc) {
    if (!aoc) return aoc;
    if (!Array.isArray(aoc.suppliers)) aoc.suppliers = [];
    const knownNames = new Set(aoc.suppliers.map((s) => (s.name || '').toLowerCase()));
    (aoc.quotations || []).forEach((q, idx) => {
      const sName = (q.supplier || '').trim();
      if (sName && !knownNames.has(sName.toLowerCase())) {
        knownNames.add(sName.toLowerCase());
        aoc.suppliers.push({
          id: 4100 + idx,
          name: sName,
          contact: q.contact || 'Verified LEYECO Vendor',
          terms: q.terms || 'Net 30',
        });
      }
    });
    if (aoc.status === 'AOC Finalized (Ready for PO)') {
      aoc.status = 'Finalized / Ready for Procurement (PO)';
    }
    const sigSamples = [SAMPLE_SIGS.bacSec, SAMPLE_SIGS.bacMem1, SAMPLE_SIGS.bacMem2, SAMPLE_SIGS.bacChair];
    aoc.signatures = (aoc.signatures || []).map((sig, i) => {
      const slotDef = BAC_COMMITTEE_SLOTS[i] || {};
      return Object.assign(
        {
          roleKey: sig.roleKey || slotDef.key || sig.role || 'BAC Member',
          slotRole: sig.slotRole || slotDef.label || sig.role || 'BAC Member',
          signerName: sig.signerName || slotDef.defaultName || 'BAC Member',
          signatureDataUrl: sig.signatureDataUrl || sigSamples[i % sigSamples.length],
        },
        sig
      );
    });
    if (!Array.isArray(aoc.history)) aoc.history = [];
    return aoc;
  }

  function getAocs() {
    const raw = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    return raw.map(normalizeAocRecord);
  }

  function saveAocs(list) {
    writeJson(STORAGE_KEYS.AOCS, list);
  }

  function ensureAocForReq(reqNo) {
    const aocs = getAocs();
    let existing = aocs.find((a) => a.reqNo === reqNo);
    if (existing) return existing;

    const req = getRequisitions().find((r) => r.rf_control_no === reqNo);
    existing = {
      reqNo,
      reqId: req ? req.id : Date.now(),
      department: req ? req.department : 'Engineering',
      requestor: req ? req.requestor : 'Staff',
      purpose: req ? req.purpose : 'Approved requisition items',
      status: 'Drafting AOC',
      requiredSignatures: 4,
      signatures: [],
      quotations: [],
      updatedAt: formatNow(),
    };
    aocs.unshift(existing);
    saveAocs(aocs);
    apiPost('bac.php', { action: 'ensure_aoc', reqNo });
    return existing;
  }

  function addAocQuotation({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms }) {
    const aocs = getAocs();
    let aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) {
      aoc = ensureAocForReq(reqNo);
      return addAocQuotation({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms });
    }
    const hasWinner = aoc.quotations.some((q) => Number(q.itemIndex) === Number(itemIndex) && q.isWinner);
    aoc.quotations.push({
      id: Date.now() + Math.floor(Math.random() * 500),
      itemIndex: Number(itemIndex),
      itemDesc,
      qty: Number(qty || 1),
      unit: unit || 'unit',
      supplier: supplier.trim(),
      brand: brand.trim(),
      unitPrice: Number(unitPrice || 0),
      terms: terms.trim(),
      isWinner: !hasWinner,
    });
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'save_aoc', reqNo, aoc });
    return aoc;
  }

  function addAocSupplier({ reqNo, name, contact, terms }) {
    const aocs = getAocs();
    let aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) {
      aoc = ensureAocForReq(reqNo);
      return addAocSupplier({ reqNo, name, contact, terms });
    }
    const cleanName = (name || '').trim();
    if (!cleanName) return aoc;

    aoc.suppliers = aoc.suppliers || [];
    if (!aoc.suppliers.some((s) => s.name.toLowerCase() === cleanName.toLowerCase())) {
      aoc.suppliers.push({
        id: Date.now() + Math.floor(Math.random() * 400),
        name: cleanName,
        contact: (contact || '').trim() || 'On file',
        terms: (terms || '').trim() || '30 days validity • Net 30',
      });
    }
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'add_supplier', reqNo, name: cleanName, contact, terms });
    return aoc;
  }

  function removeAocSupplier({ reqNo, supplierName }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    const norm = (supplierName || '').trim().toLowerCase();
    aoc.suppliers = (aoc.suppliers || []).filter((s) => s.name.toLowerCase() !== norm);
    aoc.quotations = (aoc.quotations || []).filter((q) => (q.supplier || '').trim().toLowerCase() !== norm);
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'remove_supplier', reqNo, supplierName });
    return aoc;
  }

  function upsertAocQuoteCell({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms }) {
    const aocs = getAocs();
    let aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) {
      aoc = ensureAocForReq(reqNo);
      return upsertAocQuoteCell({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms });
    }
    const supName = (supplier || '').trim();
    if (!supName) return aoc;

    const existing = (aoc.quotations || []).find(
      (q) => Number(q.itemIndex) === Number(itemIndex) && (q.supplier || '').trim().toLowerCase() === supName.toLowerCase()
    );

    if (existing) {
      existing.brand = (brand !== undefined ? brand : existing.brand).trim();
      existing.unitPrice = Number(unitPrice !== undefined ? unitPrice : existing.unitPrice);
      existing.terms = (terms !== undefined ? terms : existing.terms).trim();
    } else {
      const hasWinner = (aoc.quotations || []).some((q) => Number(q.itemIndex) === Number(itemIndex) && q.isWinner);
      aoc.quotations.push({
        id: Date.now() + Math.floor(Math.random() * 500),
        itemIndex: Number(itemIndex),
        itemDesc,
        qty: Number(qty || 1),
        unit: unit || 'unit',
        supplier: supName,
        brand: (brand || '').trim() || 'Standard Spec',
        unitPrice: Number(unitPrice || 0),
        terms: (terms || '').trim() || 'Net 30',
        isWinner: !hasWinner && Number(unitPrice || 0) > 0,
      });
    }
    aoc.updatedAt = formatNow();
    saveAocs(aocs);

    const timerKey = `${reqNo}::${itemIndex}::${supName.toLowerCase()}`;
    if (quoteCellTimers[timerKey]) clearTimeout(quoteCellTimers[timerKey]);
    const snapshot = JSON.parse(JSON.stringify(aoc));
    quoteCellTimers[timerKey] = setTimeout(() => {
      delete quoteCellTimers[timerKey];
      apiPost('bac.php', { action: 'save_aoc', reqNo, aoc: snapshot });
    }, 260);

    return aoc;
  }

  function selectAocWinner({ reqNo, quoteId, itemIndex }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    let winningSupplier = '';
    aoc.quotations = aoc.quotations.map((q) => {
      if (Number(q.itemIndex) === Number(itemIndex)) {
        const win = Number(q.id) === Number(quoteId);
        if (win) winningSupplier = q.supplier || '';
        return Object.assign({}, q, { isWinner: win });
      }
      return q;
    });
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'select_winner', reqNo, quoteId, itemIndex, supplier: winningSupplier });
    return aoc;
  }

  function submitAocForApproval(reqNo) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    aoc.status = 'For Committee Approval';
    aoc.returnRemarks = '';
    aoc.updatedAt = formatNow();
    aoc.history = aoc.history || [];
    aoc.history.unshift({
      action: 'Submitted for Committee Approval',
      actor: 'BAC Secretariat',
      remarks: 'Comparison matrix and winning suppliers submitted.',
      timestamp: formatNow(),
    });
    saveAocs(aocs);
    addNotification(
      {
        targetRole: 'BAC Member',
        title: `AOC Submitted: ${reqNo}`,
        message: `Abstract of Canvass for ${reqNo} (${aoc.department}) submitted to BAC Committee for review & signing.`,
        type: 'aoc',
        ref: reqNo,
      },
      { skipRemote: true }
    );
    apiPost('bac.php', { action: 'submit_for_approval', reqNo });
    return aoc;
  }

  function returnAocForRecanvass({ reqNo, signerName, roleKey, remarks }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    const cleanRemarks = (remarks || '').trim() || 'Recanvass requested by BAC Committee.';
    aoc.status = 'Returned for Recanvass';
    aoc.returnRemarks = cleanRemarks;
    aoc.signatures = [];
    aoc.updatedAt = formatNow();
    aoc.history = aoc.history || [];
    aoc.history.unshift({
      action: 'Returned for Recanvass',
      actor: `${signerName || 'BAC Committee'} (${roleKey || 'BAC Member'})`,
      remarks: cleanRemarks,
      timestamp: formatNow(),
    });
    saveAocs(aocs);
    addNotification(
      {
        targetRole: 'BAC Secretary',
        title: `AOC Returned for Recanvass: ${reqNo}`,
        message: `${signerName || 'BAC Committee'} returned ${reqNo} AOC: ${cleanRemarks}`,
        type: 'warning',
        ref: reqNo,
      },
      { skipRemote: true }
    );
    apiPost('bac.php', { action: 'return_recanvass', reqNo, signerName, roleKey, remarks: cleanRemarks });
    return aoc;
  }

  function syncAocWinnersToPoQueue(aoc) {
    if (!aoc || !Array.isArray(aoc.quotations)) return [];
    const winners = aoc.quotations.filter((q) => q.isWinner);
    if (!winners.length) return [];

    const pos = getPurchaseOrders();
    const bySupplier = {};
    winners.forEach((w) => {
      const supKey = (w.supplier || 'Awarded Supplier').trim();
      if (!bySupplier[supKey]) {
        bySupplier[supKey] = {
          terms: w.terms || 'Net 30 days',
          items: [],
        };
      }
      bySupplier[supKey].items.push({
        desc: `${w.itemDesc}${w.brand ? ` (${w.brand})` : ''}`,
        unit: w.unit,
        qty: Number(w.qty || 1),
        unitPrice: Number(w.unitPrice || 0),
      });
    });

    Object.keys(bySupplier).forEach((supplier, idx) => {
      const exists = pos.some(
        (p) => p.reqNo === aoc.reqNo && p.supplier.toLowerCase() === supplier.toLowerCase()
      );
      if (!exists) {
        pos.unshift({
          id: Date.now() + idx + Math.floor(Math.random() * 200),
          reqNo: aoc.reqNo,
          poNo: '',
          supplier,
          terms: bySupplier[supplier].terms,
          department: aoc.department,
          purpose: aoc.purpose,
          status: 'Ready for PO',
          items: bySupplier[supplier].items,
          createdAt: formatNow(),
        });
      }
    });

    savePurchaseOrders(pos);
    return pos;
  }

  /* --------------------------------------------------------------------------
   * Official BAC Abstract of Bids / Quotations Helpers (`leyeco_aocs_v1`)
   * ----------------------------------------------------------------------- */
  const BAC_ABSTRACT_SIGNATORIES = [
    {
      key: 'prepared_by',
      caption: 'Prepared by:',
      defaultName: 'ENGR. THOMAS JOHN C. BURERES',
      defaultRole: 'BAC Secretary',
    },
    {
      key: 'bac_member_1',
      caption: 'Certified Correct:',
      defaultName: 'ABDON B. BRIT JR., MPM',
      defaultRole: 'BAC Member',
    },
    {
      key: 'bac_member_2',
      caption: '',
      defaultName: 'FILOMENO TABADA JR.',
      defaultRole: 'BAC Member',
    },
    {
      key: 'bac_member_3',
      caption: '',
      defaultName: 'HAIDE M. MORANTE, CPA',
      defaultRole: 'BAC Member',
    },
    {
      key: 'bac_vice_chair',
      caption: '',
      defaultName: 'EDUARDO QUILAQUIL',
      defaultRole: 'BAC Vice -Chairperson',
    },
    {
      key: 'bac_chair',
      caption: '',
      defaultName: 'ENGR. DENNIS J. GASPANG',
      defaultRole: 'BAC Chairperson',
    },
  ];

  function suggestNextAbstractNo(aocsList = null) {
    const list = Array.isArray(aocsList) ? aocsList : getAocs();
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    let maxSeq = 0;
    list.forEach((a) => {
      const m = String(a?.abstractNo || '').match(/(\d+)\s*$/);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });
    const nextSeq = Math.max(list.length, maxSeq) + 1;
    return `${year}-${month}-${String(nextSeq).padStart(3, '0')}`;
  }

  function suggestNextCanvassProposalNo(aocsList = null) {
    const list = Array.isArray(aocsList) ? aocsList : getAocs();
    const year = new Date().getFullYear();
    let maxSeq = 0;
    list.forEach((a) => {
      const m = String(a?.canvassProposalNo || '').match(/^\d{4}-(\d+)/);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });
    const nextSeq = Math.max(list.length, maxSeq) + 1;
    return `${year}-${String(nextSeq).padStart(3, '0')}`;
  }

  function defaultSupplierSlots(aoc = null) {
    const existing = Array.isArray(aoc?.abstractSuppliers) && aoc.abstractSuppliers.length
      ? aoc.abstractSuppliers
      : (Array.isArray(aoc?.suppliers) ? aoc.suppliers : []).map((s) => ({
          name: s.name || '',
          address: s.address || s.contact || '',
        }));
    const slots = existing.slice(0, 6);
    while (slots.length < 3) {
      slots.push({ name: '', address: '' });
    }
    return slots;
  }

  function ensureAllBacAbstractNumbers() {
    const reqs = getRequisitions()
      .slice()
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
    if (!reqs.length) return;
    const rawList = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    let maxAbs = 0;
    let maxProp = 0;
    let changed = false;

    list.forEach((a) => {
      const ma = String(a?.abstractNo || '').match(/(\d+)\s*$/);
      if (ma) maxAbs = Math.max(maxAbs, Number.parseInt(ma[1], 10) || 0);
      const mp = String(a?.canvassProposalNo || '').match(/^\d{4}-(\d+)/);
      if (mp) maxProp = Math.max(maxProp, Number.parseInt(mp[1], 10) || 0);
    });

    let nextAbs = Math.max(list.filter((a) => a?.abstractNo).length, maxAbs) + 1;
    let nextProp = Math.max(list.filter((a) => a?.canvassProposalNo).length, maxProp) + 1;

    reqs.forEach((req) => {
      let existing = list.find((a) => String(a.reqNo) === String(req.rf_control_no));
      if (!existing) {
        existing = {
          reqNo: req.rf_control_no,
          reqId: req.id,
          department: req.department || 'Engineering',
          requestor: req.requestor || 'Staff',
          purpose: req.purpose || '',
          status: 'Drafting AOC',
          requiredSignatures: 4,
          signatures: [],
          quotations: [],
          suppliers: [],
          updatedAt: formatNow(),
        };
        list.unshift(existing);
        changed = true;
      }
      if (!existing.abstractNo) {
        existing.abstractNo = `${year}-${month}-${String(nextAbs).padStart(3, '0')}`;
        nextAbs += 1;
        changed = true;
      }
      if (!existing.canvassProposalNo) {
        existing.canvassProposalNo = `${year}-${String(nextProp).padStart(3, '0')}`;
        nextProp += 1;
        changed = true;
      }
      if (!existing.venue) {
        existing.venue = 'LEYECO III MAIN OFFICE';
        changed = true;
      }
      if (!existing.dateOpening) {
        existing.dateOpening = req.date || formatDateOnly();
        changed = true;
      }
      if (!existing.fundSource) {
        existing.fundSource = 'General Fund';
        changed = true;
      }
    });

    if (changed) {
      saveAocs(list);
    }
  }

  function syncAbstractMatrixToAocQuotations(entry, req) {
    const suppliers = defaultSupplierSlots(entry);
    const items = Array.isArray(req?.items) ? req.items : [];
    const matrix = entry.quoteMatrix && typeof entry.quoteMatrix === 'object' ? entry.quoteMatrix : {};
    const quotations = [];
    let qSeq = Date.now();

    entry.suppliers = suppliers
      .filter((s) => (s.name || '').trim())
      .map((s, idx) => ({
        id: 4100 + idx,
        name: s.name.trim(),
        contact: (s.address || '').trim() || 'Verified LEYECO Vendor',
        address: (s.address || '').trim(),
        terms: '30 days validity • Net 30',
      }));

    items.forEach((it, itemIdx) => {
      const rowMap = matrix[itemIdx] || matrix[String(itemIdx)] || {};
      suppliers.forEach((sup, supIdx) => {
        const cell = rowMap[supIdx] || rowMap[String(supIdx)] || {};
        const supName = (sup.name || '').trim();
        const price = cell.unitPrice !== '' && cell.unitPrice !== undefined ? Number(cell.unitPrice) : 0;
        const brand = (cell.brand || '').trim();
        if (!supName && !price && !brand) return;
        quotations.push({
          id: qSeq++,
          itemIndex: itemIdx,
          itemDesc: it.description || it.desc || '',
          qty: Number(it.qty || 1),
          unit: it.unit || 'pc',
          supplier: supName || `Supplier ${supIdx + 1}`,
          brand,
          unitPrice: Number.isFinite(price) ? price : 0,
          terms: 'Net 30',
          isWinner: Boolean(cell.isWinner),
        });
      });
    });

    if (quotations.length || Object.keys(matrix).length) {
      entry.quotations = quotations;
    }
  }

  function saveBacAbstractDraft(reqNo, patch = {}) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const req = getRequisitions().find((r) => String(r.rf_control_no) === String(reqNo));
    let idx = list.findIndex((a) => String(a.reqNo) === String(reqNo));

    let entry =
      idx >= 0
        ? Object.assign({}, list[idx])
        : {
            reqNo,
            reqId: req?.id || Date.now(),
            department: req?.department || '',
            requestor: req?.requestor || '',
            purpose: req?.purpose || '',
            abstractNo: suggestNextAbstractNo(list),
            canvassProposalNo: suggestNextCanvassProposalNo(list),
            rfDate: req?.date || formatDateOnly(),
            venue: 'LEYECO III MAIN OFFICE',
            dateOpening: req?.date || formatDateOnly(),
            fundSource: 'General Fund',
            remarks: '',
            status: 'Drafting AOC',
            requiredSignatures: 4,
            signatures: [],
            abstractSignatories: {},
            abstractSuppliers: defaultSupplierSlots(null),
            quoteMatrix: {},
            suppliers: [],
            quotations: [],
            updatedAt: formatNow(),
          };

    const scalarKeys = [
      'abstractNo',
      'canvassProposalNo',
      'rfDate',
      'venue',
      'dateOpening',
      'fundSource',
      'remarks',
      'extraItems',
      'status',
    ];
    scalarKeys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(patch, k)) {
        entry[k] = patch[k];
      }
    });

    if (Array.isArray(patch.abstractSuppliers)) {
      entry.abstractSuppliers = patch.abstractSuppliers.slice(0, 6).map((s) => ({
        name: String(s?.name || ''),
        address: String(s?.address || ''),
      }));
    } else if (!Array.isArray(entry.abstractSuppliers) || !entry.abstractSuppliers.length) {
      entry.abstractSuppliers = defaultSupplierSlots(entry);
    }

    if (patch.quoteMatrix && typeof patch.quoteMatrix === 'object') {
      const nextMatrix = Object.assign({}, entry.quoteMatrix || {});
      Object.keys(patch.quoteMatrix).forEach((itemIdx) => {
        const prevRow = Object.assign({}, nextMatrix[itemIdx] || {});
        const patchRow = patch.quoteMatrix[itemIdx] || {};
        Object.keys(patchRow).forEach((supIdx) => {
          prevRow[supIdx] = Object.assign({}, prevRow[supIdx] || {}, patchRow[supIdx] || {});
        });
        nextMatrix[itemIdx] = prevRow;
      });
      entry.quoteMatrix = nextMatrix;
    }

    if (patch.abstractSignatories && typeof patch.abstractSignatories === 'object') {
      entry.abstractSignatories = Object.assign({}, entry.abstractSignatories || {}, patch.abstractSignatories);
    }

    if (req) {
      entry.reqId = req.id;
      if (req.ownerUid && !entry.reqOwnerUid) {
        entry.reqOwnerUid = req.ownerUid;
      }
      entry.department = req.department || entry.department;
      entry.requestor = req.requestor || entry.requestor;
      entry.purpose = req.purpose || entry.purpose;
      if (!entry.rfDate) entry.rfDate = req.date || '';
    }

    syncAbstractMatrixToAocQuotations(entry, req);
    entry.updatedAt = formatNow();
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.unshift(entry);
    }
    saveAocs(list);
    const isImmediateAocCloudSync = Boolean(
      patch.abstractSignatories ||
      Array.isArray(patch.abstractSuppliers) ||
      patch.status
    );
    scheduleBacAbstractCloudSync(entry, isImmediateAocCloudSync);
    apiPost('bac.php', { action: 'save_aoc', reqNo, aoc: entry });
    return buildMergedBacAbstract(req || reqNo);
  }

  const aocCloudSyncTimers = new Map();

  function mergeAocsWithCloud(localList, cloudList) {
    const byReqNo = new Map();
    (Array.isArray(localList) ? localList : []).forEach((a) => {
      if (a && a.reqNo) byReqNo.set(String(a.reqNo), a);
    });
    (Array.isArray(cloudList) ? cloudList : []).forEach((ca) => {
      if (!ca || !ca.reqNo) return;
      const key = String(ca.reqNo);
      const prev = byReqNo.get(key) || {};
      byReqNo.set(key, Object.assign({}, prev, ca));
    });
    return Array.from(byReqNo.values());
  }

  function scheduleBacAbstractCloudSync(entry, immediate = false) {
    const sdk = global.LeyecoFirebaseSDK;
    if (!sdk || typeof sdk.saveBacAbstract !== 'function' || !sdk.isSignedIn()) return;
    if (!entry || !entry.reqNo) return;
    const key = String(entry.reqNo);
    const snapshot = Object.assign({}, entry);
    const prevTimer = aocCloudSyncTimers.get(key);
    if (prevTimer) {
      clearTimeout(prevTimer);
      aocCloudSyncTimers.delete(key);
    }
    const runSave = () => {
      aocCloudSyncTimers.delete(key);
      sdk.saveBacAbstract(snapshot).catch(() => {});
    };
    if (immediate) {
      runSave();
    } else {
      aocCloudSyncTimers.set(key, setTimeout(runSave, 450));
    }
  }

  function addBacAbstractSupplier(reqNo) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged) return null;
    const nextSuppliers = merged.suppliers.slice();
    if (nextSuppliers.length >= 6) return merged;
    nextSuppliers.push({ name: '', address: '' });
    return saveBacAbstractDraft(reqNo, { abstractSuppliers: nextSuppliers });
  }

  function removeBacAbstractSupplier(reqNo, supIdx = null) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged || merged.suppliers.length <= 3) return merged;
    const idx =
      supIdx !== null && Number.isInteger(Number(supIdx))
        ? Number(supIdx)
        : merged.suppliers.length - 1;
    if (idx < 0 || idx >= merged.suppliers.length) return merged;

    const nextSuppliers = merged.suppliers.slice();
    nextSuppliers.splice(idx, 1);

    const nextMatrix = {};
    const rawList = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    const aoc = (Array.isArray(rawList) ? rawList : []).find((a) => String(a.reqNo) === String(reqNo));
    const oldMatrix = aoc?.quoteMatrix || {};
    Object.keys(oldMatrix).forEach((itemIdx) => {
      const row = oldMatrix[itemIdx] || {};
      const rebuiltRow = {};
      Object.keys(row).forEach((sKey) => {
        const sNum = Number(sKey);
        if (!Number.isFinite(sNum) || sNum === idx) return;
        const targetIdx = sNum > idx ? sNum - 1 : sNum;
        rebuiltRow[targetIdx] = Object.assign({}, row[sKey]);
      });
      nextMatrix[itemIdx] = rebuiltRow;
    });

    const rawCopy = Array.isArray(rawList) ? rawList.slice() : [];
    const hitIdx = rawCopy.findIndex((a) => String(a.reqNo) === String(reqNo));
    if (hitIdx >= 0) {
      rawCopy[hitIdx] = Object.assign({}, rawCopy[hitIdx], {
        abstractSuppliers: nextSuppliers,
        quoteMatrix: nextMatrix,
      });
      saveAocs(rawCopy);
    }
    return saveBacAbstractDraft(reqNo, { abstractSuppliers: nextSuppliers });
  }

  function toggleBacAbstractWinner(reqNo, itemIdx, supIdx) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged) return null;
    const item = merged.items[Number(itemIdx)];
    if (!item) return merged;
    const currentlyWon = Boolean(item.quotes?.[Number(supIdx)]?.isWinner);
    const rowPatch = {};
    merged.suppliers.forEach((_, sIdx) => {
      rowPatch[sIdx] = { isWinner: sIdx === Number(supIdx) ? !currentlyWon : false };
    });
    return saveBacAbstractDraft(reqNo, {
      quoteMatrix: {
        [Number(itemIdx)]: rowPatch,
      },
    });
  }

  function autoSelectLowestBidsForAbstract(reqNo) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged) return null;
    const matrixPatch = {};
    const awardsBySupplier = new Map();

    merged.items.forEach((it, itemIdx) => {
      let bestSupIdx = -1;
      let bestPrice = Infinity;
      (it.quotes || []).forEach((q, sIdx) => {
        const p = Number(q?.unitPrice || 0);
        if (p > 0 && p < bestPrice) {
          bestPrice = p;
          bestSupIdx = sIdx;
        }
      });
      const rowPatch = {};
      merged.suppliers.forEach((sup, sIdx) => {
        const isWin = sIdx === bestSupIdx;
        rowPatch[sIdx] = {
          unitPrice: it.quotes?.[sIdx]?.unitPrice ?? '',
          brand: it.quotes?.[sIdx]?.brand ?? '',
          isWinner: isWin,
        };
        if (isWin) {
          const supLabel = (sup.name || `SUPPLIER ${sIdx + 1}`).trim().toUpperCase();
          if (!awardsBySupplier.has(supLabel)) awardsBySupplier.set(supLabel, []);
          awardsBySupplier.get(supLabel).push(it.itemNo);
        }
      });
      matrixPatch[itemIdx] = rowPatch;
    });

    let remarks = merged.remarks || '';
    if (awardsBySupplier.size === 1) {
      const [winnerName] = Array.from(awardsBySupplier.keys());
      remarks = `REMARKS:\nBASED ON THE EVALUATION OF THE SUBMITTED QUOTATIONS, ${winnerName} OFFERED THE LOWEST CALCULATED AND RESPONSIVE BID; THUS, THE AWARD IS RECOMMENDED TO THE SAID SUPPLIER.`;
    } else if (awardsBySupplier.size > 1) {
      const parts = Array.from(awardsBySupplier.entries()).map(
        ([supName, itemNos]) => `${supName} – ITEM NOS. ${itemNos.join(', ')}`
      );
      remarks = `REMARKS:\nUPON EVALUATION OF THE SUBMITTED QUOTATIONS, THE FOLLOWING SUPPLIERS ARE RECOMMENDED FOR AWARD BASED ON THE LOWEST OFFERED PRICES PER ITEM: ${parts.join('; ')}.`;
    }

    return saveBacAbstractDraft(reqNo, {
      quoteMatrix: matrixPatch,
      remarks,
    });
  }

  function buildMergedBacAbstract(reqOrControlNo) {
    const req =
      reqOrControlNo && typeof reqOrControlNo === 'object'
        ? reqOrControlNo
        : getRequisitions().find(
            (r) =>
              String(r.rf_control_no) === String(reqOrControlNo) ||
              Number(r.id) === Number(reqOrControlNo)
          );
    if (!req) return null;

    const aoc = getAocs().find((a) => String(a.reqNo) === String(req.rf_control_no)) || null;
    const poRec = getPurchaseOrders().find((p) => String(p.reqNo) === String(req.rf_control_no)) || null;
    const suppliers = defaultSupplierSlots(aoc);
    const matrix = aoc?.quoteMatrix && typeof aoc.quoteMatrix === 'object' ? aoc.quoteMatrix : {};
    const legacyQuotes = Array.isArray(aoc?.quotations) ? aoc.quotations : [];

    const items = (Array.isArray(req.items) ? req.items : []).map((it, itemIdx) => {
      const qty = Number(it.qty || 0);
      const rowMatrix = matrix[itemIdx] || matrix[String(itemIdx)] || {};
      const quotes = suppliers.map((sup, supIdx) => {
        const mCell = rowMatrix[supIdx] || rowMatrix[String(supIdx)];
        if (mCell) {
          const rawP = mCell.unitPrice !== '' && mCell.unitPrice !== undefined ? Number(mCell.unitPrice) : '';
          const pNum = Number.isFinite(rawP) ? rawP : 0;
          return {
            unitPrice: rawP,
            brand: String(mCell.brand || ''),
            amount: rawP !== '' && pNum > 0 ? qty * pNum : 0,
            isWinner: Boolean(mCell.isWinner),
          };
        }
        const legMatch = legacyQuotes.find(
          (q) =>
            Number(q.itemIndex) === Number(itemIdx) &&
            (q.supplier || '').trim().toLowerCase() === (sup.name || '').trim().toLowerCase() &&
            (sup.name || '').trim() !== ''
        );
        if (legMatch) {
          const pNum = Number(legMatch.unitPrice || 0);
          return {
            unitPrice: pNum > 0 ? pNum : '',
            brand: String(legMatch.brand || ''),
            amount: pNum > 0 ? qty * pNum : 0,
            isWinner: Boolean(legMatch.isWinner),
          };
        }
        return { unitPrice: '', brand: '', amount: 0, isWinner: false };
      });

      return {
        itemNo: itemIdx + 1,
        reqItemIdx: itemIdx,
        qty,
        unit: it.unit || '',
        description: it.description || it.desc || '',
        quotes,
      };
    });

    const grandTotals = suppliers.map((_, supIdx) =>
      items.reduce((sum, it) => sum + Number(it.quotes?.[supIdx]?.amount || 0), 0)
    );

    const storedSigs = aoc?.abstractSignatories && typeof aoc.abstractSignatories === 'object'
      ? aoc.abstractSignatories
      : {};
    const aocBacSec = (aoc?.signatures || []).find((s) => s.roleKey === 'BAC Secretary');

    const signatories = {};
    BAC_ABSTRACT_SIGNATORIES.forEach((def) => {
      const saved = storedSigs[def.key] || {};
      const fallbackSig =
        def.key === 'prepared_by'
          ? poRec?.preparedBySignature || aocBacSec?.signatureDataUrl || null
          : null;
      const sigUrl = saved.signature_data_url || fallbackSig;
      signatories[def.key] = {
        key: def.key,
        caption: def.caption,
        name:
          saved.name ||
          (def.key === 'prepared_by' && poRec?.preparedByName
            ? String(poRec.preparedByName).toUpperCase()
            : def.defaultName),
        roleLabel: saved.roleLabel || def.defaultRole,
        signature_data_url: sigUrl,
        signed_at:
          saved.signed_at ||
          (def.key === 'prepared_by' ? poRec?.preparedBySignedAt || aocBacSec?.signedAt || null : null),
      };
    });

    return {
      reqId: req.id,
      reqNo: req.rf_control_no,
      rfDate: aoc?.rfDate || req.date || '',
      abstractNo: aoc?.abstractNo || '',
      canvassProposalNo: aoc?.canvassProposalNo || '',
      venue: aoc?.venue || 'LEYECO III MAIN OFFICE',
      dateOpening: aoc?.dateOpening || req.date || formatDateOnly(),
      fundSource: aoc?.fundSource || poRec?.sourceOfFund || 'General Fund',
      department: req.department || '',
      requestor: req.requestor || '',
      purpose: req.purpose || '',
      reqStatus: req.status || 'Pending Approval',
      reqStage: req.current_stage || 'Department Head',
      suppliers,
      items,
      grandTotals,
      remarks: aoc?.remarks || '',
      signatories,
    };
  }

  function signAocCommittee({ reqNo, slotIndex = null, signerName, signerRole, signatureDataUrl = null }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;

    aoc.signatures = aoc.signatures || [];
    const totalReq = Number(aoc.requiredSignatures || BAC_COMMITTEE_SLOTS.length);
    const sigSamples = [SAMPLE_SIGS.bacSec, SAMPLE_SIGS.bacMem1, SAMPLE_SIGS.bacMem2, SAMPLE_SIGS.bacChair];

    let targetIdx =
      slotIndex !== null && slotIndex !== undefined
        ? Number(slotIndex)
        : BAC_COMMITTEE_SLOTS.findIndex((slot) => !aoc.signatures.some((s) => s.roleKey === slot.key));
    if (targetIdx < 0 || targetIdx >= totalReq) {
      targetIdx = Math.min(aoc.signatures.length, totalReq - 1);
    }

    const slotDef = BAC_COMMITTEE_SLOTS[targetIdx] || {
      key: signerRole || 'BAC Member',
      label: signerRole || 'BAC Committee Member',
      defaultName: signerName || 'BAC Committee Member',
    };

    const existingRoleKey = slotDef.key;
    const alreadySignedSlot = aoc.signatures.some((s) => s.roleKey === existingRoleKey);
    if (!alreadySignedSlot && aoc.signatures.length < totalReq) {
      const profile = getProfile(existingRoleKey);
      const sigImg = signatureDataUrl || profile?.specimenSignature || sigSamples[targetIdx % sigSamples.length];
      const finalName = signerName && targetIdx === 0 ? signerName : profile?.fullName || slotDef.defaultName;

      aoc.signatures.push({
        roleKey: existingRoleKey,
        slotRole: slotDef.label,
        signerName: finalName,
        signatureDataUrl: sigImg,
        signedAt: formatNow(),
      });

      aoc.history = aoc.history || [];
      aoc.history.unshift({
        action: `Signed by ${slotDef.label}`,
        actor: finalName,
        remarks: 'Committee member affixed e-signature on AOC.',
        timestamp: formatNow(),
      });
    }

    const hasChair = aoc.signatures.some((s) => s.roleKey === 'BAC Chairperson');
    const done = aoc.signatures.length >= totalReq && hasChair;
    aoc.status = done ? 'Finalized / Ready for Procurement (PO)' : 'Partial Committee Approval';
    aoc.updatedAt = formatNow();
    saveAocs(aocs);

    if (done) {
      syncAocWinnersToPoQueue(aoc);
      const reqs = getRequisitions();
      const hitReq = reqs.find((r) => r.rf_control_no === reqNo);
      if (hitReq) {
        hitReq.current_stage = 'Procurement PO';
        saveRequisitions(reqs);
      }
      addNotification(
        {
          targetRole: 'Purchaser',
          title: `AOC Finalized: ${reqNo}`,
          message: `All ${totalReq}/${totalReq} BAC Committee signatures complete for ${reqNo}. Generate Purchase Order(s) now.`,
          type: 'aoc',
          ref: reqNo,
        },
        { skipRemote: true }
      );
      addNotification(
        {
          targetRole: 'Requestor',
          title: `AOC Approved for ${reqNo}`,
          message: `Winning suppliers finalized for ${reqNo}; forwarded to Procurement for PO issuance.`,
          type: 'signature',
          ref: reqNo,
        },
        { skipRemote: true }
      );
    }

    apiPost('bac.php', {
      action: 'sign_committee',
      reqNo,
      slotIndex,
      signerName,
      signerRole,
      signatureDataUrl,
    });

    return aoc;
  }

  /* --------------------------------------------------------------------------
   * Purchase Orders (`leyeco_pos_v1`) & Warehouse Receiving / Archive (`leyeco_archive_v1`)
   * ----------------------------------------------------------------------- */
  function defaultPurchaseOrders() {
    return [
      {
        id: 7001,
        reqNo: 'RF-2025-098',
        poNo: '',
        supplier: 'Visayas Tech Solutions Inc.',
        supplierContact: 'Palo, Leyte • (053) 323-9001',
        terms: '14 days delivery • Net 15',
        deliveryPlace: 'LEYECO III Central Warehouse, Tunga, Leyte',
        department: 'IT',
        purpose: 'Field metering tablets & portable thermal printer kit',
        status: 'Ready for PO',
        items: [
          { desc: 'Rugged Meter Reading Tablet 10" (Samsung Galaxy Tab Active)', unit: 'unit', qty: 6, unitPrice: 21500 },
        ],
        createdAt: 'Dec 06, 2026, 02:15 PM',
      },
      {
        id: 7002,
        reqNo: 'RF-2026-000',
        poNo: 'PO-2026-001',
        supplier: 'Eastern Visayas Office Mart',
        supplierContact: 'Justice Romualdez St., Tacloban City • (053) 321-7710',
        terms: '7 days delivery • Check',
        deliveryPlace: 'LEYECO III Central Warehouse, Tunga, Leyte',
        department: 'Finance',
        purpose: 'Billing office thermal receipt rolls and toner backup',
        status: 'PO Issued',
        items: [
          { desc: 'Thermal Billing Roll 80mm', unit: 'box', qty: 10, unitPrice: 820 },
          { desc: 'Laser Toner Cartridge TN-2380', unit: 'pc', qty: 2, unitPrice: 3250 },
        ],
        preparedByName: 'Lorna Mercado',
        preparedBySignature: SAMPLE_SIGS.purchaser,
        approvedByName: 'Dir. Arturo Villanueva',
        approvedBySignature: SAMPLE_SIGS.gm,
        createdAt: 'Dec 05, 2026, 10:00 AM',
        issuedAt: 'Dec 06, 2026, 04:00 PM',
      },
      {
        id: 7020,
        reqNo: 'RF-2026-020',
        poNo: 'PO-2026-020',
        isCanvassDraft: true,
        supplier: 'VISAYAS ELECTRICAL & HARDWARE SUPPLY CORP.',
        supplierContact: 'Real St., Tacloban City • (053) 321-8840',
        date: 'Dec 17, 2026',
        sourceOfFund: 'CAPEX 2026',
        conforme: 'PEDRO SANTOS / DEC 17, 2026',
        terms: '15 days delivery • Net 30',
        deliveryPlace: 'LEYECO III Office, Real St., Balire, Tunga, Leyte',
        department: 'TSD (TECHNICAL SERVICES DEPARTMENT)',
        purpose:
          '20-item bulk procurement of distribution line hardware, protection devices, and line crew materials for Feeder 1–3 rehabilitation.',
        status: 'Canvassing Ready',
        preparedByName: 'ENGR. THOMAS JOHN C. BURERES',
        preparedBySignature: SAMPLE_SIGS.bacSec,
        preparedBySignedAt: 'Dec 17, 2026, 08:28 AM',
        itemOverrides: {},
        extraItems: [],
        createdAt: 'Dec 17, 2026, 08:26 AM',
      },
    ];
  }

  function normalizePoRecord(po) {
    if (!po) return po;
    const purchaserProf = getProfile('Purchaser');
    const gmProf = getProfile('General Manager');
    if (!po.deliveryPlace) po.deliveryPlace = 'LEYECO III Office, Real St., Balire, Tunga, Leyte';
    if (!po.supplierContact) {
      const aocs = readJson(STORAGE_KEYS.AOCS, defaultAocs);
      const hitAoc = aocs.find((a) => a.reqNo === po.reqNo);
      const hitSup = hitAoc?.suppliers?.find(
        (s) => (s.name || '').trim().toLowerCase() === (po.supplier || '').trim().toLowerCase()
      );
      po.supplierContact = hitSup?.contact || 'Verified LEYECO Vendor on file';
    }
    if (po.poNo && !po.isCanvassDraft) {
      if (!po.preparedByName) po.preparedByName = purchaserProf?.fullName || 'Lorna Mercado';
      if (!po.preparedBySignature) po.preparedBySignature = purchaserProf?.specimenSignature || SAMPLE_SIGS.purchaser;
      if (!po.approvedByName) po.approvedByName = gmProf?.fullName || 'Dir. Arturo Villanueva';
      if (!po.approvedBySignature) po.approvedBySignature = gmProf?.specimenSignature || SAMPLE_SIGS.gm;
    }
    return po;
  }

  function suggestNextPoNo() {
    const pos = getPurchaseOrders();
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;
    let maxSeq = 0;
    pos.forEach((p) => {
      const m = String(p?.poNo || '').match(/^PO-\d{4}-(\d+)/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });
    const next = Math.max(pos.filter((p) => p?.poNo).length, maxSeq) + 1;
    return `${prefix}${String(next).padStart(3, '0')}`;
  }

  const poCloudSyncTimers = new Map();

  function mergePurchaseOrdersWithCloud(localList, cloudList) {
    const byReqNo = new Map();
    (Array.isArray(localList) ? localList : []).forEach((p) => {
      if (p && p.reqNo) byReqNo.set(String(p.reqNo), p);
    });
    (Array.isArray(cloudList) ? cloudList : []).forEach((cp) => {
      if (!cp || !cp.reqNo) return;
      const key = String(cp.reqNo);
      const prev = byReqNo.get(key) || {};
      byReqNo.set(key, Object.assign({}, prev, cp, { isCanvassDraft: cp.isCanvassDraft !== false }));
    });
    return Array.from(byReqNo.values());
  }

  function schedulePurchaseOrderCloudSync(entry, immediate = false) {
    const sdk = global.LeyecoFirebaseSDK;
    if (!sdk || typeof sdk.savePurchaseOrder !== 'function' || !sdk.isSignedIn()) return;
    if (!entry || !entry.reqNo) return;
    const key = String(entry.reqNo);
    const snapshot = Object.assign({}, entry);
    const prevTimer = poCloudSyncTimers.get(key);
    if (prevTimer) {
      clearTimeout(prevTimer);
      poCloudSyncTimers.delete(key);
    }
    const runSave = () => {
      poCloudSyncTimers.delete(key);
      sdk.savePurchaseOrder(snapshot).catch(() => {});
    };
    if (immediate) {
      runSave();
    } else {
      poCloudSyncTimers.set(key, setTimeout(runSave, 450));
    }
  }

  function saveCanvassPoDraft(reqNo, patch = {}) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const req = getRequisitions().find((r) => String(r.rf_control_no) === String(reqNo));
    let idx = list.findIndex((p) => String(p.reqNo) === String(reqNo));

    let entry =
      idx >= 0
        ? Object.assign({}, list[idx], { isCanvassDraft: true })
        : {
            id: Date.now() + Math.floor(Math.random() * 400),
            reqNo,
            reqId: req?.id || Date.now(),
            reqOwnerUid: req?.ownerUid || '',
            poNo: '',
            supplier: '',
            date: req?.date || formatDateOnly(),
            sourceOfFund: '',
            conforme: '',
            deliveryPlace: 'LEYECO III Office, Real St., Balire, Tunga, Leyte',
            department: req?.department || '',
            purpose: req?.purpose || '',
            status: 'Canvassing Draft',
            isCanvassDraft: true,
            itemOverrides: {},
            extraItems: [],
            items: [],
            preparedByName: '',
            preparedBySignature: null,
            preparedBySignedAt: null,
            createdAt: formatNow(),
          };

    const allowedKeys = [
      'poNo',
      'poAutoAssigned',
      'supplier',
      'supplierContact',
      'terms',
      'deliveryPlace',
      'date',
      'sourceOfFund',
      'conforme',
      'extraItems',
      'status',
      'preparedByName',
      'preparedBySignature',
      'preparedBySignedAt',
    ];
    allowedKeys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(patch, k)) {
        entry[k] = k === 'conforme' ? String(patch[k] || '').toUpperCase() : patch[k];
      }
    });

    if (patch.itemOverrides && typeof patch.itemOverrides === 'object') {
      const mergedOverrides = Object.assign({}, entry.itemOverrides || {});
      Object.keys(patch.itemOverrides).forEach((itemIdx) => {
        mergedOverrides[itemIdx] = Object.assign(
          {},
          mergedOverrides[itemIdx] || {},
          patch.itemOverrides[itemIdx] || {}
        );
      });
      entry.itemOverrides = mergedOverrides;
    }

    if (req) {
      entry.reqId = req.id;
      if (req.ownerUid && !entry.reqOwnerUid) {
        entry.reqOwnerUid = req.ownerUid;
      }
      entry.department = req.department || entry.department;
      entry.purpose = req.purpose || entry.purpose;
      entry.items = (req.items || []).map((it, i) => {
        const ov = (entry.itemOverrides && entry.itemOverrides[i]) || {};
        const qty = Number(it.qty || 0);
        const unitPrice =
          ov.unitPrice !== undefined && ov.unitPrice !== ''
            ? Number(ov.unitPrice)
            : Number(it.est_unit_cost || 0);
        return {
          desc: it.description || it.desc || '',
          unit: it.unit || '',
          qty,
          unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
          sourceOfFund: ov.sourceOfFund !== undefined ? ov.sourceOfFund : entry.sourceOfFund || '',
          brand: ov.brand !== undefined ? ov.brand : '',
        };
      });
    }

    entry.updatedAt = formatNow();
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.unshift(entry);
    }

    savePurchaseOrders(list);
    if (patch.preparedBySignature) {
      saveBacAbstractDraft(reqNo, {
        abstractSignatories: {
          prepared_by: {
            name: String(entry.preparedByName || 'ENGR. THOMAS JOHN C. BURERES').toUpperCase(),
            roleLabel: 'BAC Secretary',
            signature_data_url: entry.preparedBySignature,
            signed_at: entry.preparedBySignedAt || formatNow(),
          },
        },
      });
    }
    const isImmediateCloudSync = Boolean(
      patch.preparedBySignature ||
      patch.poAutoAssigned ||
      Object.prototype.hasOwnProperty.call(patch, 'extraItems')
    );
    schedulePurchaseOrderCloudSync(entry, isImmediateCloudSync);
    apiPost('bac.php', { action: 'save_canvass_po', reqNo, po: entry });
    return buildMergedCanvassPo(req || reqNo);
  }

  function ensureAllCanvassPoNumbers() {
    const reqs = getRequisitions()
      .slice()
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
    if (!reqs.length) return;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;
    let maxSeq = 0;
    let changed = false;

    list.forEach((p) => {
      const m = String(p?.poNo || '').match(/^PO-\d{4}-(\d+)/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });

    let nextSeq = Math.max(list.filter((p) => p?.poNo).length, maxSeq) + 1;
    reqs.forEach((req) => {
      const existing = list.find((p) => String(p.reqNo) === String(req.rf_control_no));
      if (existing && (existing.poNo || existing.poAutoAssigned)) return;
      const autoNo = `${prefix}${String(nextSeq).padStart(3, '0')}`;
      nextSeq += 1;
      changed = true;
      if (existing) {
        existing.poNo = autoNo;
        existing.poAutoAssigned = true;
        existing.isCanvassDraft = true;
      } else {
        list.unshift({
          id: Date.now() + nextSeq,
          reqNo: req.rf_control_no,
          reqId: req.id,
          poNo: autoNo,
          poAutoAssigned: true,
          supplier: '',
          date: req.date || formatDateOnly(),
          sourceOfFund: '',
          conforme: '',
          deliveryPlace: 'LEYECO III Office, Real St., Balire, Tunga, Leyte',
          department: req.department || '',
          purpose: req.purpose || '',
          status: 'Canvassing Draft',
          isCanvassDraft: true,
          itemOverrides: {},
          items: [],
          preparedByName: '',
          preparedBySignature: null,
          preparedBySignedAt: null,
          createdAt: formatNow(),
        });
      }
    });

    if (changed) {
      savePurchaseOrders(list);
    }
  }

  function addCanvassPoExtraItem(reqNo) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList : [];
    const poRec = list.find((p) => String(p.reqNo) === String(reqNo));
    const currentExtras = Array.isArray(poRec?.extraItems) ? poRec.extraItems.slice() : [];
    currentExtras.push({
      qty: '',
      unit: '',
      description: '',
      sourceOfFund: poRec?.sourceOfFund || '',
      unitPrice: '',
      brand: '',
    });
    return saveCanvassPoDraft(reqNo, { extraItems: currentExtras });
  }

  function updateCanvassPoExtraItem(reqNo, extraIdx, itemPatch = {}) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList : [];
    const poRec = list.find((p) => String(p.reqNo) === String(reqNo));
    const currentExtras = Array.isArray(poRec?.extraItems) ? poRec.extraItems.slice() : [];
    const idx = Number(extraIdx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= currentExtras.length) return null;
    currentExtras[idx] = Object.assign({}, currentExtras[idx], itemPatch);
    return saveCanvassPoDraft(reqNo, { extraItems: currentExtras });
  }

  function removeCanvassPoExtraItem(reqNo, extraIdx) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList : [];
    const poRec = list.find((p) => String(p.reqNo) === String(reqNo));
    const currentExtras = Array.isArray(poRec?.extraItems) ? poRec.extraItems.slice() : [];
    const idx = Number(extraIdx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= currentExtras.length) return null;
    currentExtras.splice(idx, 1);
    return saveCanvassPoDraft(reqNo, { extraItems: currentExtras });
  }

  function buildMergedCanvassPo(reqOrControlNo) {
    const req =
      reqOrControlNo && typeof reqOrControlNo === 'object'
        ? reqOrControlNo
        : getRequisitions().find(
            (r) =>
              String(r.rf_control_no) === String(reqOrControlNo) ||
              Number(r.id) === Number(reqOrControlNo)
          );
    if (!req) return null;

    const poList = getPurchaseOrders();
    const poRec = poList.find((p) => String(p.reqNo) === String(req.rf_control_no)) || null;
    const aoc = getAocs().find((a) => String(a.reqNo) === String(req.rf_control_no)) || null;
    const winnerQuote = (aoc?.quotations || []).find((q) => q && q.isWinner) || null;
    const overrides = poRec?.itemOverrides || {};
    const globalFund = poRec?.sourceOfFund || '';

    const baseItems = (Array.isArray(req.items) ? req.items : []).map((it, i) => {
      const ov = overrides[i] || overrides[String(i)] || {};
      const itemAocWinner = (aoc?.quotations || []).find(
        (q) => Number(q.itemIndex) === Number(i) && q.isWinner
      );
      const qty = Number(it.qty || 0);
      const rawPrice =
        ov.unitPrice !== undefined && ov.unitPrice !== ''
          ? Number(ov.unitPrice)
          : itemAocWinner && Number(itemAocWinner.unitPrice) > 0
            ? Number(itemAocWinner.unitPrice)
            : it.est_unit_cost !== undefined && it.est_unit_cost !== ''
              ? Number(it.est_unit_cost)
              : 0;
      const unitPrice = Number.isFinite(rawPrice) ? rawPrice : 0;
      const sourceOfFund =
        ov.sourceOfFund !== undefined && ov.sourceOfFund !== ''
          ? String(ov.sourceOfFund)
          : String(it.source_of_fund || globalFund || '');
      const brand =
        ov.brand !== undefined && ov.brand !== ''
          ? String(ov.brand)
          : String(it.brand || itemAocWinner?.brand || '');
      return {
        itemNo: i + 1,
        reqItemIdx: i,
        isExtra: false,
        qty,
        unit: it.unit || '',
        description: it.description || it.desc || '',
        sourceOfFund,
        unitPrice,
        brand,
        total: qty * unitPrice,
      };
    });

    const extraItems = (Array.isArray(poRec?.extraItems) ? poRec.extraItems : []).map((ex, j) => {
      const qtyRaw = ex.qty !== undefined && ex.qty !== '' ? Number(ex.qty) : '';
      const qtyNum = Number.isFinite(Number(qtyRaw)) ? Number(qtyRaw) : 0;
      const priceNum =
        ex.unitPrice !== undefined && ex.unitPrice !== '' && Number.isFinite(Number(ex.unitPrice))
          ? Number(ex.unitPrice)
          : 0;
      return {
        itemNo: baseItems.length + j + 1,
        extraIdx: j,
        isExtra: true,
        qty: qtyRaw,
        unit: ex.unit || '',
        description: ex.description || '',
        sourceOfFund: ex.sourceOfFund !== undefined ? String(ex.sourceOfFund) : '',
        unitPrice: priceNum,
        brand: ex.brand || '',
        total: qtyNum * priceNum,
      };
    });

    const mergedItems = baseItems.concat(extraItems);
    const grandTotal = mergedItems.reduce((sum, it) => sum + Number(it.total || 0), 0);
    const sigs = req.signatories || {};

    const aocBacSec = (aoc?.signatures || []).find((s) => s.roleKey === 'BAC Secretary');
    const preparedSig = poRec?.preparedBySignature || aocBacSec?.signatureDataUrl || null;
    const preparedName = preparedSig
      ? (poRec?.preparedByName || aocBacSec?.signerName || 'ENGR. THOMAS JOHN C. BURERES')
      : 'ENGR. THOMAS JOHN C. BURERES';

    const budgetSlot = sigs.budget_approved || {};
    const budgetSigned = Boolean(budgetSlot.signature_data_url);
    const fundsName = budgetSigned
      ? (budgetSlot.name || 'ABRAHAM MENDIOLA ABARCA, JR.')
      : 'ABRAHAM MENDIOLA ABARCA, JR.';

    const auditorSlot = sigs.checked_by || {};
    const auditorSigned = Boolean(auditorSlot.signature_data_url);
    const preAuditedName = auditorSigned
      ? (auditorSlot.name || 'RENEE AGUIRRE ONG, CPA')
      : 'RENEE AGUIRRE ONG, CPA';

    const gmSlot = sigs.approved_by || {};
    const gmSigned = Boolean(gmSlot.signature_data_url);
    const approvedName = gmSigned
      ? (gmSlot.name || 'DR. ALLAN LAMPARAZ LANIBA, OFS')
      : 'DR. ALLAN LAMPARAZ LANIBA, OFS';

    return {
      reqId: req.id,
      reqNo: req.rf_control_no,
      department: req.department || '',
      requestor: req.requestor || '',
      purpose: req.purpose || '',
      reqStatus: req.status || 'Pending Approval',
      reqStage: req.current_stage || 'Department Head',
      poNo: poRec?.poNo || '',
      supplier: poRec?.supplier || winnerQuote?.supplier || '',
      date: poRec?.date || req.date || '',
      sourceOfFund: globalFund,
      conforme: String(poRec?.conforme || '').toUpperCase(),
      deliveryPlace: poRec?.deliveryPlace || 'LEYECO III Office, Real St., Balire, Tunga, Leyte',
      items: mergedItems,
      grandTotal,
      reqSignatories: sigs,
      poSignatories: {
        prepared_by: {
          title: 'Prepared by:',
          name: preparedName,
          roleLabel: 'BAC Secretary',
          signature_data_url: preparedSig,
          signed_at: poRec?.preparedBySignedAt || aocBacSec?.signedAt || null,
          status: preparedSig ? 'signed' : 'pending',
        },
        funds_availability: {
          title: 'Funds Availability:',
          name: fundsName,
          roleLabel: 'Accounting Div. Supervisor/Budget Officer',
          signature_data_url: budgetSlot.signature_data_url || null,
          signed_at: budgetSlot.signed_at || null,
          status: budgetSigned ? 'signed' : (budgetSlot.status || 'pending'),
        },
        pre_audited_by: {
          title: 'Pre-Audited by:',
          name: preAuditedName,
          roleLabel: 'Internal Audit Dept. Manager',
          signature_data_url: auditorSlot.signature_data_url || null,
          signed_at: auditorSlot.signed_at || null,
          status: auditorSigned ? 'signed' : (auditorSlot.status || 'pending'),
        },
        approved_by: {
          title: 'Approved by:',
          name: approvedName,
          roleLabel: 'General Manager',
          signature_data_url: gmSlot.signature_data_url || null,
          signed_at: gmSlot.signed_at || null,
          status: gmSigned ? 'signed' : (gmSlot.status || 'pending'),
        },
      },
    };
  }

  function getPurchaseOrders() {
    const list = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders).map(normalizePoRecord);
    if (!serverHydrated) {
      const has7020 = list.some((p) => Number(p.id) === 7020 || String(p.reqNo) === 'RF-2026-020');
      if (!has7020) {
        const seed7020 = defaultPurchaseOrders().find((p) => Number(p.id) === 7020);
        if (seed7020) {
          list.push(normalizePoRecord(seed7020));
          writeJson(STORAGE_KEYS.PURCHASE_ORDERS, list);
        }
      }
    }
    return list;
  }

  function savePurchaseOrders(list) {
    writeJson(STORAGE_KEYS.PURCHASE_ORDERS, list);
  }

  function generatePurchaseOrder(poAwardId, customDetails = {}) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poAwardId));
    if (!item) return null;

    if (customDetails.supplierContact) item.supplierContact = customDetails.supplierContact.trim();
    if (customDetails.terms) item.terms = customDetails.terms.trim();
    if (customDetails.deliveryPlace) item.deliveryPlace = customDetails.deliveryPlace.trim();

    if (!item.poNo) {
      const issuedCount = pos.filter((p) => p.poNo).length + 1;
      item.poNo = `PO-2026-${String(issuedCount).padStart(3, '0')}`;
    }

    const purchaserProf = getProfile('Purchaser');
    const gmProf = getProfile('General Manager');

    item.preparedByName = customDetails.preparedByName || purchaserProf?.fullName || 'Lorna Mercado';
    item.preparedBySignature =
      customDetails.preparedBySignature || purchaserProf?.specimenSignature || SAMPLE_SIGS.purchaser;
    item.approvedByName = gmProf?.fullName || 'Dir. Arturo Villanueva';
    item.approvedBySignature = gmProf?.specimenSignature || SAMPLE_SIGS.gm;

    item.status = 'PO Issued';
    item.issuedAt = formatNow();
    savePurchaseOrders(pos);

    const reqs = getRequisitions();
    const hitReq = reqs.find((r) => r.rf_control_no === item.reqNo);
    if (hitReq) {
      hitReq.current_stage = 'Warehouse Receiving';
      saveRequisitions(reqs);
    }

    addNotification(
      {
        targetRole: 'Warehouse Head',
        title: `Purchase Order Issued: ${item.poNo}`,
        message: `${item.poNo} (${item.reqNo}) issued to ${item.supplier}. Prepare for delivery logging.`,
        type: 'delivery',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    addNotification(
      {
        targetRole: 'Requestor',
        title: `PO Issued: ${item.poNo}`,
        message: `Procurement issued ${item.poNo} for ${item.reqNo} (${item.supplier}).`,
        type: 'info',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    apiPost('procurement.php', {
      action: 'generate_po',
      poAwardId: item.id,
      reqNo: item.reqNo,
      supplier: item.supplier,
      customDetails,
    });
    return normalizePoRecord(item);
  }

  async function dispatchPurchaseOrderEmail(poId) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poId));
    return apiPost('procurement.php', {
      action: 'dispatch_po_email',
      poId: item ? item.id : Number(poId),
      poNo: item ? item.poNo : '',
    });
  }

  function defaultArchiveRecords() {
    return [
      {
        id: 8001,
        reqNo: 'RF-2025-089',
        poNo: 'PO-2025-089',
        department: 'Finance',
        requestor: 'Ana Mae Cruz',
        purpose: 'Annual official receipt booklets & teller ribbon stock replenishment',
        supplier: 'Eastern Visayas Office Mart',
        supplierContact: 'Justice Romualdez St., Tacloban City',
        terms: '7 days delivery • Check',
        completedDate: 'Nov 28, 2026',
        amount: 9450,
        remarks: 'Complete delivery verified DR #3904.',
        warehouseByName: 'Ramonito Villanueva',
        warehouseBySignature: SAMPLE_SIGS.warehouse,
        receivedItems: [
          { desc: 'Official Thermal Receipt Roll 80mm', orderedQty: 10, receivedQty: 10, unit: 'box', unitPrice: 720, verified: true },
          { desc: 'Teller Printer Ribbon FX-2190', orderedQty: 5, receivedQty: 5, unit: 'pc', unitPrice: 450, verified: true },
        ],
        status: 'Completed & Archived',
      },
      {
        id: 8002,
        reqNo: 'RF-2025-092',
        poNo: 'PO-2025-092',
        department: 'Engineering',
        requestor: 'Engr. Carlo Reyes',
        purpose: 'Feeder 1 Guy Anchor & Pole Bracket replacement hardware',
        supplier: 'Leyte Power Supply Co.',
        supplierContact: 'Real St., Tacloban City • (053) 321-4410',
        terms: '15 days delivery • Net 30',
        completedDate: 'Dec 01, 2026',
        amount: 46800,
        remarks: 'Delivered & inspected with zero variance.',
        warehouseByName: 'Ramonito Villanueva',
        warehouseBySignature: SAMPLE_SIGS.warehouse,
        receivedItems: [
          { desc: 'Galvanized Guy Anchor Rod 5/8"', orderedQty: 30, receivedQty: 30, unit: 'pc', unitPrice: 960, verified: true },
          { desc: 'Pole Mount Crossarm Bracket', orderedQty: 20, receivedQty: 20, unit: 'pc', unitPrice: 900, verified: true },
        ],
        status: 'Completed & Archived',
      },
    ];
  }

  function normalizeArchiveRecord(rec) {
    if (!rec) return rec;
    const whProf = getProfile('Warehouse Head');
    if (!rec.warehouseByName) rec.warehouseByName = whProf?.fullName || 'Ramonito Villanueva';
    if (!rec.warehouseBySignature) rec.warehouseBySignature = whProf?.specimenSignature || SAMPLE_SIGS.warehouse;
    if (!rec.receivedItems || !rec.receivedItems.length) {
      rec.receivedItems = [
        { desc: 'Verified PO Line Items', orderedQty: 1, receivedQty: 1, unit: 'lot', unitPrice: Number(rec.amount || 0), verified: true },
      ];
    }
    return rec;
  }

  function getArchiveRecords() {
    return readJson(STORAGE_KEYS.ARCHIVE, defaultArchiveRecords).map(normalizeArchiveRecord);
  }

  function saveArchiveRecords(list) {
    writeJson(STORAGE_KEYS.ARCHIVE, list);
  }

  function completeDeliveryAndArchive({ poId, receivedItems, remarks, receivedBy }) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poId));
    if (!item) return null;

    const whProf = getProfile('Warehouse Head');
    const receiverName = receivedBy || whProf?.fullName || 'Ramonito Villanueva';
    const receiverSig = whProf?.specimenSignature || SAMPLE_SIGS.warehouse;

    item.status = 'Completed & Archived';
    item.completedDate = formatDateOnly();
    item.receivingRemarks = (remarks || '').trim() || 'Verified complete against Purchase Order.';
    item.receivedItems = receivedItems || item.items;
    savePurchaseOrders(pos);

    const amount = (item.items || []).reduce(
      (sum, it) => sum + Number(it.qty || it.orderedQty || 0) * Number(it.unitPrice || 0),
      0
    );

    const archive = getArchiveRecords();
    const record = normalizeArchiveRecord({
      id: Date.now(),
      reqNo: item.reqNo,
      poNo: item.poNo || item.reqNo,
      department: item.department,
      requestor: item.requestor || 'Staff Requestor',
      purpose: item.purpose || '',
      supplier: item.supplier,
      supplierContact: item.supplierContact || 'Verified LEYECO Vendor',
      terms: item.terms || 'Net 30',
      completedDate: formatDateOnly(),
      amount,
      remarks: item.receivingRemarks,
      warehouseByName: receiverName,
      warehouseBySignature: receiverSig,
      receivedItems: item.receivedItems,
      status: 'Completed & Archived',
    });
    archive.unshift(record);
    saveArchiveRecords(archive);

    const reqs = getRequisitions();
    const hitReq = reqs.find((r) => r.rf_control_no === item.reqNo);
    if (hitReq) {
      hitReq.status = 'Completed';
      hitReq.current_stage = 'Completed & Archived';
      if (record.requestor === 'Staff Requestor' && hitReq.requestor) {
        record.requestor = hitReq.requestor;
        saveArchiveRecords(archive);
      }
      saveRequisitions(reqs);
    }

    addNotification(
      {
        targetRole: 'Requestor',
        title: `Delivery Completed: ${item.poNo}`,
        message: `${item.poNo} (${item.reqNo}) received cleanly at Warehouse and moved to Archive.`,
        type: 'delivery',
        ref: item.reqNo,
      },
      { skipRemote: true }
    );
    addNotification(
      {
        targetRole: 'Purchaser',
        title: `PO Delivered & Closed: ${item.poNo}`,
        message: `${item.supplier} delivery for ${item.poNo} has been logged & archived by Warehouse.`,
        type: 'delivery',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    apiPost('warehouse.php', {
      action: 'complete_delivery',
      poId: item.id,
      poNo: item.poNo,
      receivedItems: item.receivedItems,
      remarks: item.receivingRemarks,
      receivedBy: receiverName,
    });
    return record;
  }

  function logPartialDelivery({ poId, receivedItems, remarks, receivedBy }) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poId));
    if (!item) return null;

    const whProf = getProfile('Warehouse Head');
    const receiverName = receivedBy || whProf?.fullName || 'Ramonito Villanueva';
    const cleanRemarks = (remarks || '').trim() || 'Partial delivery logged; remaining items on backorder.';
    const nowText = formatNow();

    item.status = 'Partially Delivered';
    item.receivedItems = receivedItems || item.items;
    item.receivingRemarks = item.receivingRemarks
      ? `${item.receivingRemarks} | [${nowText} • ${receiverName}] ${cleanRemarks}`
      : `[${nowText} • ${receiverName}] ${cleanRemarks}`;
    savePurchaseOrders(pos);

    const reqs = getRequisitions();
    const hitReq = reqs.find((r) => r.rf_control_no === item.reqNo);
    if (hitReq && hitReq.status !== 'Completed') {
      hitReq.current_stage = 'Warehouse Partial Delivery (Backorder)';
      saveRequisitions(reqs);
    }

    const backorderCount = (item.receivedItems || []).filter(
      (ri) => Number(ri.receivedQty ?? 0) < Number(ri.orderedQty ?? ri.qty ?? 0)
    ).length;

    addNotification(
      {
        targetRole: 'Purchaser',
        title: `Partial Delivery Logged: ${item.poNo}`,
        message: `${item.poNo} (${item.supplier}): partial receipt recorded by ${receiverName} (${backorderCount} item(s) still on backorder).`,
        type: 'warning',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    addNotification(
      {
        targetRole: 'Requestor',
        title: `Partial Delivery: ${item.poNo}`,
        message: `Warehouse logged a partial delivery for ${item.poNo} (${item.reqNo}). Remaining balance stays open for supplier backorder.`,
        type: 'delivery',
        ref: item.reqNo,
      },
      { skipRemote: true }
    );

    apiPost('warehouse.php', {
      action: 'partial_delivery',
      poId: item.id,
      poNo: item.poNo,
      receivedItems: item.receivedItems,
      remarks: cleanRemarks,
      receivedBy: receiverName,
    });

    return normalizePoRecord(item);
  }

  /* --------------------------------------------------------------------------
   * Cross-Tab & Server Sync Subscription (`window` `storage` + MySQL sync)
   * ----------------------------------------------------------------------- */
  function subscribeToStorage(callback) {
    inTabSubscribers.add(callback);
    const watched = new Set(Object.values(STORAGE_KEYS));
    const handler = (event) => {
      if (!event.key || watched.has(event.key)) {
        callback(event.key);
      }
    };
    window.addEventListener('storage', handler);
    return () => {
      inTabSubscribers.delete(callback);
      window.removeEventListener('storage', handler);
    };
  }

  // Initial background pull from Firestore/server state + live sync + focus refresh
  syncFromServer();
  window.addEventListener('leyeco:firebase-auth-changed', (ev) => {
    if (ev?.detail?.user) {
      syncFromServer();
      startCloudLiveSyncIfSignedIn();
    }
  });
  window.addEventListener('focus', () => {
    const now = Date.now();
    if (now - lastFocusSyncAt > 4000) {
      lastFocusSyncAt = now;
      syncFromServer();
    }
  });

  /* --------------------------------------------------------------------------
   * HTML5 <canvas> Signature Pad (Mouse, Touch & Stylus — Transparent PNG Export)
   * ----------------------------------------------------------------------- */
  function createSignaturePad(canvas, onChange) {
    if (!canvas) return null;
    if (typeof canvas.setAttribute === 'function') {
      if (!canvas.hasAttribute('role')) canvas.setAttribute('role', 'img');
      if (!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label', 'Signature drawing pad');
    }
    const ctx = canvas.getContext('2d');
    let isDrawing = false;
    let hasStrokes = false;
    let lastPoint = null;

    function prepareSurface() {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || canvas.width || 460;
      const height = rect.height || canvas.height || 165;
      const dpr = Math.max(window.devicePixelRatio || 1, 1);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function getPoint(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }

    function handlePointerDown(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      isDrawing = true;
      lastPoint = getPoint(e);

      ctx.beginPath();
      ctx.arc(lastPoint.x, lastPoint.y, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      hasStrokes = true;
      onChange?.(true);
    }

    function handlePointerMove(e) {
      if (!isDrawing) return;
      e.preventDefault();
      const current = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(current.x, current.y);
      ctx.stroke();
      lastPoint = current;
      hasStrokes = true;
    }

    function handlePointerUp(e) {
      if (!isDrawing) return;
      e.preventDefault();
      isDrawing = false;
      lastPoint = null;
    }

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);
    canvas.addEventListener('pointerleave', handlePointerUp);

    prepareSurface();

    return {
      clear() {
        hasStrokes = false;
        prepareSurface();
        onChange?.(false);
      },
      resize() {
        if (!hasStrokes) {
          prepareSurface();
        }
      },
      isEmpty() {
        return !hasStrokes;
      },
      toDataURL() {
        return canvas.toDataURL('image/png');
      },
    };
  }

  /**
   * Shared auto-append & dynamic `required` handler for Requisition Item tables.
   */
  function attachAutoAddItemRows(tbodyEl, createRowFn, onRecalc) {
    if (!tbodyEl || typeof createRowFn !== 'function') return null;

    function syncRowRequiredAttrs() {
      const rows = Array.from(tbodyEl.querySelectorAll('.item-row'));
      rows.forEach((row, idx) => {
        const descEl = row.querySelector('.item-desc');
        const unitEl = row.querySelector('.item-unit');
        const qtyEl = row.querySelector('.item-qty');
        const costEl = row.querySelector('.item-cost');
        const hasAny = Boolean((descEl?.value || '').trim() || (unitEl?.value || '').trim());
        const isReq = idx === 0 || hasAny;
        [descEl, unitEl, qtyEl, costEl].forEach((el) => {
          if (!el) return;
          if (isReq) el.setAttribute('required', '');
          else el.removeAttribute('required');
        });
      });
    }

    function maybeAppendRow(triggerTarget) {
      const rows = Array.from(tbodyEl.querySelectorAll('.item-row'));
      if (!rows.length) return;
      const lastRow = rows[rows.length - 1];
      if (triggerTarget && !lastRow.contains(triggerTarget)) {
        syncRowRequiredAttrs();
        return;
      }
      const descVal = (lastRow.querySelector('.item-desc')?.value || '').trim();
      const unitVal = (lastRow.querySelector('.item-unit')?.value || '').trim();
      if (descVal && unitVal) {
        const nextRow = createRowFn();
        tbodyEl.appendChild(nextRow);
        syncRowRequiredAttrs();
        onRecalc?.();
      } else {
        syncRowRequiredAttrs();
      }
    }

    tbodyEl.addEventListener('input', (e) => {
      syncRowRequiredAttrs();
      const lastRow = tbodyEl.querySelector('.item-row:last-child');
      if (!lastRow || !lastRow.contains(e.target)) return;
      if (e.target.classList.contains('item-cost') || e.target.classList.contains('item-remarks')) {
        const costVal = Number(lastRow.querySelector('.item-cost')?.value || 0);
        if (e.target.classList.contains('item-remarks') || costVal > 0) {
          maybeAppendRow(e.target);
        }
      }
    });

    tbodyEl.addEventListener('change', (e) => {
      maybeAppendRow(e.target);
    });

    syncRowRequiredAttrs();
    return { syncRowRequiredAttrs, maybeAppendRow };
  }

  const StoreAPI = {
    STORAGE_KEYS,
    SIGNATORY_SLOTS,
    BAC_COMMITTEE_SLOTS,
    BAC_ABSTRACT_SIGNATORIES,
    STAGE_FLOW,
    ROLE_TO_SLOT,
    formatNow,
    formatDateOnly,
    computeRequisitionTotal,
    getProfiles,
    getProfile,
    saveProfile,
    registerInitialSignature,
    getUserSignatures,
    getCurrentUserSignatureState,
    registerUserInitialSignature,
    getAllRegisteredUserSignatures,
    getRequisitions,
    saveRequisitions,
    getRequisitionById,
    createRequisition,
    approveAndSignRequisition,
    disapproveRequisition,
    resubmitRequisition,
    cancelRequisition,
    getChangeRequests,
    submitChangeRequest,
    reviewChangeRequest,
    getSigHistory,
    getSignatureHistory: getSigHistory,
    getNotifications,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
    getAocs,
    saveAocs,
    ensureAocForReq,
    addAocSupplier,
    removeAocSupplier,
    upsertAocQuoteCell,
    addAocQuotation,
    selectAocWinner,
    submitAocForApproval,
    returnAocForRecanvass,
    signAocCommittee,
    suggestNextAbstractNo,
    suggestNextCanvassProposalNo,
    ensureAllBacAbstractNumbers,
    saveBacAbstractDraft,
    addBacAbstractSupplier,
    removeBacAbstractSupplier,
    toggleBacAbstractWinner,
    autoSelectLowestBidsForAbstract,
    buildMergedBacAbstract,
    getPurchaseOrders,
    savePurchaseOrders,
    generatePurchaseOrder,
    dispatchPurchaseOrderEmail,
    suggestNextPoNo,
    ensureAllCanvassPoNumbers,
    addCanvassPoExtraItem,
    updateCanvassPoExtraItem,
    removeCanvassPoExtraItem,
    saveCanvassPoDraft,
    buildMergedCanvassPo,
    attachAutoAddItemRows,
    getArchiveRecords,
    getArchive: getArchiveRecords,
    saveArchiveRecords,
    completeDeliveryAndArchive,
    logPartialDelivery,
    subscribeToStorage,
    syncFromServer,
    createSignaturePad,
  };

  // --- Automatic Live Signature Shape Matching ---
  const SESSION_LOGIN_SIG_KEY = 'leyeco_session_login_sig_v1';
  const SIG_GRID_W = 64;
  const SIG_GRID_H = 32;
  const SIGNATURE_MATCH_THRESHOLD = 0.68;
  let _testSignatureRasterizer = null;
  const _activeVerifyLocks = new Set();

  function isSamplePlaceholderSignature(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return true;
    const trimmed = dataUrl.trim().toLowerCase();
    return !trimmed || trimmed.startsWith('data:image/svg+xml');
  }

  function getSessionLoginSignature() {
    try {
      const val = global.sessionStorage ? global.sessionStorage.getItem(SESSION_LOGIN_SIG_KEY) : '';
      return val && !isSamplePlaceholderSignature(val) ? val : '';
    } catch (e) {
      return '';
    }
  }

  function setSessionLoginSignature(signatureDataUrl) {
    try {
      if (!global.sessionStorage) return;
      if (signatureDataUrl && !isSamplePlaceholderSignature(signatureDataUrl)) {
        global.sessionStorage.setItem(SESSION_LOGIN_SIG_KEY, String(signatureDataUrl));
      } else {
        global.sessionStorage.removeItem(SESSION_LOGIN_SIG_KEY);
      }
    } catch (e) {
      // ignore storage errors
    }
  }

  function clearSessionLoginSignature() {
    try {
      if (global.sessionStorage) {
        global.sessionStorage.removeItem(SESSION_LOGIN_SIG_KEY);
      }
    } catch (e) {
      // ignore
    }
  }

  function setSignatureRasterizerForTest(fn) {
    _testSignatureRasterizer = typeof fn === 'function' ? fn : null;
  }

  function rasterizeSignatureDataUrl(dataUrl) {
    if (_testSignatureRasterizer) {
      return Promise.resolve(_testSignatureRasterizer(dataUrl));
    }
    return new Promise((resolve, reject) => {
      if (typeof Image !== 'function' || typeof document === 'undefined' || typeof document.createElement !== 'function') {
        reject(new Error('Canvas rasterizer unavailable'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const w = Math.max(1, Math.min(480, img.naturalWidth || img.width || 420));
          const h = Math.max(1, Math.min(200, img.naturalHeight || img.height || 130));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            reject(new Error('2D context unavailable'));
            return;
          }
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          resolve({ data: imgData.data, width: w, height: h });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Failed to decode signature image'));
      img.src = dataUrl;
    });
  }

  function extractSignatureFeatures(buf, w, h) {
    if (!buf || w < 4 || h < 4) return null;
    const totalPixels = w * h;
    const isRgba = buf.length >= totalPixels * 4;
    let hasWhiteBg = false;
    if (isRgba) {
      const corners = [
        0,
        (w - 1) * 4,
        (h - 1) * w * 4,
        ((h - 1) * w + (w - 1)) * 4,
      ];
      let whiteCorners = 0;
      for (let c = 0; c < corners.length; c++) {
        const idx = corners[c];
        if (buf[idx + 3] > 200 && buf[idx] > 240 && buf[idx + 1] > 240 && buf[idx + 2] > 240) {
          whiteCorners++;
        }
      }
      hasWhiteBg = whiteCorners >= 3;
    }

    const isInkAt = (x, y) => {
      const pos = y * w + x;
      if (!isRgba) return buf[pos] > 0;
      const idx = pos * 4;
      const a = buf[idx + 3];
      if (a <= 24) return false;
      if (!hasWhiteBg) return true;
      return (buf[idx] + buf[idx + 1] + buf[idx + 2]) / 3 < 235;
    };

    let minX = w;
    let maxX = -1;
    let minY = h;
    let maxY = -1;
    let inkCount = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (isInkAt(x, y)) {
          inkCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (inkCount < 8 || (maxX - minX < 3 && maxY - minY < 3)) {
      return null;
    }

    const bw = Math.max(1, maxX - minX + 1);
    const bh = Math.max(1, maxY - minY + 1);
    const aspect = Math.max(4, bw) / Math.max(4, bh);

    const grid = new Uint8Array(SIG_GRID_W * SIG_GRID_H);
    const splatX = bw < SIG_GRID_W ? Math.min(2, Math.floor(SIG_GRID_W / bw)) : 0;
    const splatY = bh < SIG_GRID_H ? Math.min(2, Math.floor(SIG_GRID_H / bh)) : 0;

    for (let y = minY; y <= maxY; y++) {
      const gyBase = Math.min(SIG_GRID_H - 1, Math.floor(((y - minY) / bh) * SIG_GRID_H));
      for (let x = minX; x <= maxX; x++) {
        if (!isInkAt(x, y)) continue;
        const gxBase = Math.min(SIG_GRID_W - 1, Math.floor(((x - minX) / bw) * SIG_GRID_W));
        for (let dy = 0; dy <= splatY; dy++) {
          const gy = Math.min(SIG_GRID_H - 1, gyBase + dy);
          for (let dx = 0; dx <= splatX; dx++) {
            const gx = Math.min(SIG_GRID_W - 1, gxBase + dx);
            grid[gy * SIG_GRID_W + gx] = 1;
          }
        }
      }
    }

    const dilated = new Uint8Array(SIG_GRID_W * SIG_GRID_H);
    const zones = new Float64Array(16); // 8 cols x 2 rows
    const projX = new Float64Array(SIG_GRID_W);
    const projY = new Float64Array(SIG_GRID_H);
    let activeCells = 0;

    for (let gy = 0; gy < SIG_GRID_H; gy++) {
      for (let gx = 0; gx < SIG_GRID_W; gx++) {
        if (!grid[gy * SIG_GRID_W + gx]) continue;
        activeCells++;
        projX[gx]++;
        projY[gy]++;
        const zx = Math.min(7, Math.floor((gx * 8) / SIG_GRID_W));
        const zy = Math.min(1, Math.floor((gy * 2) / SIG_GRID_H));
        zones[zy * 8 + zx]++;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= SIG_GRID_H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= SIG_GRID_W) continue;
            dilated[ny * SIG_GRID_W + nx] = 1;
          }
        }
      }
    }

    return {
      grid,
      dilated,
      zones,
      projX,
      projY,
      aspect,
      fillRatio: activeCells / (SIG_GRID_W * SIG_GRID_H),
      activeCells,
      inkCount,
    };
  }

  function cosineSim(vecA, vecB) {
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dot += vecA[i] * vecB[i];
      magA += vecA[i] * vecA[i];
      magB += vecB[i] * vecB[i];
    }
    if (magA === 0 || magB === 0) return 0;
    return dot / (Math.sqrt(magA) * Math.sqrt(magB));
  }

  function compareSignatureBitmaps(bufA, wA, hA, bufB, wB, hB) {
    const featA = extractSignatureFeatures(bufA, wA, hA);
    const featB = extractSignatureFeatures(bufB, wB, hB);
    if (!featA || !featB) {
      return { matched: false, score: 0, reason: 'incomplete' };
    }

    let hitAinB = 0;
    let hitBinA = 0;
    let exactHits = 0;
    const total = SIG_GRID_W * SIG_GRID_H;
    for (let i = 0; i < total; i++) {
      const a = featA.grid[i];
      const b = featB.grid[i];
      if (a && b) exactHits++;
      if (a && featB.dilated[i]) hitAinB++;
      if (b && featA.dilated[i]) hitBinA++;
    }

    const recallA = featA.activeCells ? hitAinB / featA.activeCells : 0;
    const recallB = featB.activeCells ? hitBinA / featB.activeCells : 0;
    const f1Soft = recallA + recallB > 0 ? (2 * recallA * recallB) / (recallA + recallB) : 0;
    const exactOverlap = (2 * exactHits) / Math.max(1, featA.activeCells + featB.activeCells);
    const shapeScore = 0.78 * f1Soft + 0.22 * exactOverlap;

    const zoneScore = cosineSim(featA.zones, featB.zones);
    const projScore = 0.5 * (cosineSim(featA.projX, featB.projX) + cosineSim(featA.projY, featB.projY));
    const aspectRatio = Math.min(featA.aspect, featB.aspect) / Math.max(featA.aspect, featB.aspect);
    const aspectScore = Math.pow(aspectRatio, 0.55);
    const maxFill = Math.max(0.08, featA.fillRatio, featB.fillRatio);
    const fillScore = 1 - Math.min(1, Math.abs(featA.fillRatio - featB.fillRatio) / maxFill);

    const score =
      0.38 * shapeScore +
      0.25 * zoneScore +
      0.17 * projScore +
      0.12 * aspectScore +
      0.08 * fillScore;

    const rounded = Math.round(score * 1000) / 1000;
    return {
      matched: score >= SIGNATURE_MATCH_THRESHOLD,
      score: rounded,
      reason: score >= SIGNATURE_MATCH_THRESHOLD ? 'matched' : 'mismatch',
      details: {
        shapeScore: Math.round(shapeScore * 1000) / 1000,
        zoneScore: Math.round(zoneScore * 1000) / 1000,
        projScore: Math.round(projScore * 1000) / 1000,
        aspectScore: Math.round(aspectScore * 1000) / 1000,
        fillScore: Math.round(fillScore * 1000) / 1000,
      },
    };
  }

  function resolveReferenceSignatureForCurrentUser({ phase = 'action', roleKey = '' } = {}) {
    const state = getCurrentUserSignatureState(roleKey);
    const officialSig =
      state && state.specimenSignature && !isSamplePlaceholderSignature(state.specimenSignature)
        ? state.specimenSignature
        : '';

    if (phase === 'login') {
      return officialSig;
    }

    const sessionSig = getSessionLoginSignature();
    return sessionSig || officialSig || '';
  }

  function canRunSignatureMatchNow({ phase = 'action', roleKey = '' } = {}) {
    const refSig = resolveReferenceSignatureForCurrentUser({ phase, roleKey });
    if (!refSig) return false;
    if (_testSignatureRasterizer) return true;
    return (
      typeof Image === 'function' &&
      typeof document !== 'undefined' &&
      typeof document.createElement === 'function'
    );
  }

  async function verifySignatureMatch(drawnDataUrl, referenceDataUrl) {
    if (!drawnDataUrl || typeof drawnDataUrl !== 'string') {
      return { matched: false, score: 0, reason: 'empty', message: 'Please draw your signature first.' };
    }
    if (!referenceDataUrl || isSamplePlaceholderSignature(referenceDataUrl)) {
      return { matched: true, score: 1, reason: 'no_reference', message: '' };
    }
    if (drawnDataUrl === referenceDataUrl) {
      return { matched: true, score: 1, reason: 'identical', message: '' };
    }

    const [bmpDrawn, bmpRef] = await Promise.all([
      rasterizeSignatureDataUrl(drawnDataUrl),
      rasterizeSignatureDataUrl(referenceDataUrl),
    ]);

    const res = compareSignatureBitmaps(
      bmpDrawn.data,
      bmpDrawn.width,
      bmpDrawn.height,
      bmpRef.data,
      bmpRef.width,
      bmpRef.height
    );

    if (res.reason === 'incomplete') {
      return {
        ...res,
        message: 'Drawn signature is too faint or incomplete to verify. Please sign clearly and try again.',
      };
    }

    return {
      ...res,
      message: res.matched
        ? ''
        : 'Signature does not match your official/login signature. Please affix your matching signature.',
    };
  }

  async function verifyCurrentUserSignatureMatch(drawnDataUrl, { phase = 'action', roleKey = '' } = {}) {
    const refSig = resolveReferenceSignatureForCurrentUser({ phase, roleKey });
    if (!refSig) {
      return { matched: true, score: 1, reason: 'no_reference', message: '' };
    }
    const result = await verifySignatureMatch(drawnDataUrl, refSig);
    if (!result.matched && result.reason === 'mismatch') {
      return {
        ...result,
        message:
          phase === 'login'
            ? 'Signature does not match your official registered signature. Access denied — please draw your matching signature.'
            : 'Signature does not match your login/official signature. Submission blocked — please affix your matching signature.',
      };
    }
    return result;
  }

  async function verifyCurrentUserSignatureMatchGuarded(
    lockKey,
    drawnDataUrl,
    { phase = 'action', roleKey = '', buttonEl = null } = {}
  ) {
    const key = `${phase}:${roleKey || 'default'}:${lockKey || 'action'}`;
    if (_activeVerifyLocks.has(key)) {
      return { matched: false, busy: true, score: 0, reason: 'busy', message: '' };
    }
    _activeVerifyLocks.add(key);
    const prevDisabled = buttonEl ? Boolean(buttonEl.disabled) : false;
    if (buttonEl) buttonEl.disabled = true;
    try {
      return await verifyCurrentUserSignatureMatch(drawnDataUrl, { phase, roleKey });
    } catch (e) {
      return {
        matched: false,
        score: 0,
        reason: 'decode_error',
        message: 'Unable to verify signature image. Please clear and draw your signature again.',
      };
    } finally {
      _activeVerifyLocks.delete(key);
      if (buttonEl) buttonEl.disabled = prevDisabled;
    }
  }

  function runWithSignatureMatchCheck({
    drawnDataUrl,
    phase = 'action',
    roleKey = '',
    buttonEl = null,
    onMismatch,
    onVerified,
  }) {
    if (!canRunSignatureMatchNow({ phase, roleKey })) {
      if (typeof onVerified === 'function') {
        onVerified(drawnDataUrl, { matched: true, score: 1, reason: 'skipped' });
      }
      return;
    }

    const lockKey = (buttonEl && buttonEl.id) || 'action';
    verifyCurrentUserSignatureMatchGuarded(lockKey, drawnDataUrl, {
      phase,
      roleKey,
      buttonEl,
    }).then((result) => {
      if (!result || result.busy) return;
      if (!result.matched) {
        if (typeof onMismatch === 'function') onMismatch(result);
        return;
      }
      if (typeof onVerified === 'function') onVerified(drawnDataUrl, result);
    });
  }

  async function verifyPadSignatureMatch(
    pad,
    { lockKey = 'action', phase = 'action', roleKey = '', buttonEl = null, onMismatch = null } = {}
  ) {
    if (!pad || typeof pad.toDataURL !== 'function') return true;
    const res = await verifyCurrentUserSignatureMatchGuarded(lockKey, pad.toDataURL(), {
      phase,
      roleKey,
      buttonEl,
    });
    if (!res || !res.matched) {
      if (res && !res.busy && typeof onMismatch === 'function') {
        onMismatch(
          res.message ||
            'Signature does not match your login/official signature. Submission blocked — please affix your matching signature.'
        );
      }
      return false;
    }
    return true;
  }

  Object.assign(StoreAPI, {
    SIGNATURE_MATCH_THRESHOLD,
    isSamplePlaceholderSignature,
    getSessionLoginSignature,
    setSessionLoginSignature,
    clearSessionLoginSignature,
    setSignatureRasterizerForTest,
    compareSignatureBitmaps,
    resolveReferenceSignatureForCurrentUser,
    canRunSignatureMatchNow,
    verifySignatureMatch,
    verifyCurrentUserSignatureMatch,
    verifyCurrentUserSignatureMatchGuarded,
    verifyPadSignatureMatch,
    runWithSignatureMatchCheck,
  });

  global.LeyecoRequisitionStore = StoreAPI;
  // Backward-compatible alias for Admin Dashboard & existing modules
  global.LeyecoSignatureStore = StoreAPI;
})(window);
