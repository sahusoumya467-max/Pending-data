import test from 'node:test';
import assert from 'node:assert/strict';
import { 
    authenticateUser, 
    getTimeOfDay, 
    getTimedWelcomeContent, 
    TIMING_WISE_CONTENT,
    validateRating,
    getRatingLabel,
    calculateAverageRating,
    formatClientModalDetails,
    getFestivalAndOccasionInfo,
    calculateEmiWithBankingCharges,
    isFeatureAccessible,
    isMaintenanceActive,
    parseEnableDisableSheet,
    validateMaintenanceSecretCode,
    VALID_MAINTENANCE_SECRET_CODES,
    calculatePercentageGrowth,
    getPreviousDayBaseline,
    calculateDayOverDayFromRows,
    estimateHistoricalTurnaroundTime,
    addBusinessDays,
    parseDateString,
    calculateSlaForecast,
    getVisiblePendingColumnIndices,
    classifyTaggingStatus,
    computeBranchTaggingSummary
} from './dashboardLogic';

test('authenticateUser: validates master password correctly', () => {
    const res1 = authenticateUser('Credit@123');
    assert.equal(res1.success, true);
    assert.equal(res1.user, 'MASTER');

    const res2 = authenticateUser('Soumya@123');
    assert.equal(res2.success, true);
    assert.equal(res2.user, 'MASTER');
});

test('authenticateUser: validates branch names case-insensitively', () => {
    const res1 = authenticateUser('odagaon');
    assert.equal(res1.success, true);
    assert.equal(res1.user, 'Odagaon');

    const res2 = authenticateUser('ASKA');
    assert.equal(res2.success, true);
    assert.equal(res2.user, 'Aska');
});

test('getTimeOfDay: correctly categorizes all 24 hours', () => {
    // Morning: 5 to 11
    assert.equal(getTimeOfDay(5), 'morning');
    assert.equal(getTimeOfDay(9), 'morning');
    assert.equal(getTimeOfDay(11), 'morning');

    // Afternoon: 12 to 16
    assert.equal(getTimeOfDay(12), 'afternoon');
    assert.equal(getTimeOfDay(14), 'afternoon');
    assert.equal(getTimeOfDay(16), 'afternoon');

    // Evening: 17 to 20
    assert.equal(getTimeOfDay(17), 'evening');
    assert.equal(getTimeOfDay(19), 'evening');
    assert.equal(getTimeOfDay(20), 'evening');

    // Night: 21 to 4
    assert.equal(getTimeOfDay(21), 'night');
    assert.equal(getTimeOfDay(23), 'night');
    assert.equal(getTimeOfDay(0), 'night');
    assert.equal(getTimeOfDay(4), 'night');
});

test('getTimedWelcomeContent: provides valid content for each time period', () => {
    const hours = [8, 13, 18, 22]; // morning, afternoon, evening, night
    for (const h of hours) {
        const content = getTimedWelcomeContent(h);
        assert.ok(content.image.startsWith('https://images.unsplash.com'));
        assert.ok(content.shayari.length > 20);
        assert.ok(content.badge.length > 0);
        assert.ok(content.greeting.includes('Welcome to Credit'));
    }
});

test('getTimedWelcomeContent: changes selection and avoids immediate repeat when possible', () => {
    const first = getTimedWelcomeContent(8, -1);
    const second = getTimedWelcomeContent(8, first.index);
    assert.notEqual(first.index, second.index);
});

test('validateRating: checks valid star rating values between 1 and 5', () => {
    assert.equal(validateRating(1), true);
    assert.equal(validateRating(5), true);
    assert.equal(validateRating(3), true);
    assert.equal(validateRating(0), false);
    assert.equal(validateRating(6), false);
    assert.equal(validateRating(3.5), false);
});

test('getRatingLabel: returns descriptive labels for ratings', () => {
    assert.ok(getRatingLabel(5).includes('Outstanding'));
    assert.ok(getRatingLabel(1).includes('Needs Improvement'));
});

test('calculateAverageRating: computes accurate average and count', () => {
    const res = calculateAverageRating([5, 4, 5, 5, 4]);
    assert.equal(res.average, 4.6);
    assert.equal(res.count, 5);
});

test('formatClientModalDetails: correctly formats client modal fields and handles fallbacks', () => {
    const populated = formatClientModalDetails('100234', 'Sunita Devi', 'Maa Tarini SHG', 'KYC image blank', 'Please re-upload voter ID');
    assert.equal(populated.loanId, '100234');
    assert.equal(populated.memberName, 'Sunita Devi');
    assert.equal(populated.groupName, 'Maa Tarini SHG');
    assert.equal(populated.subCategory, 'KYC image blank');
    assert.equal(populated.cmRemarks, 'Please re-upload voter ID');

    const empty = formatClientModalDetails('', '', '', '', '');
    assert.equal(empty.loanId, '-');
    assert.equal(empty.memberName, '-');
    assert.equal(empty.groupName, '-');
    assert.equal(empty.subCategory, 'None / Not Specified');
    assert.equal(empty.cmRemarks, 'No remarks recorded');
});

test('getFestivalAndOccasionInfo: correctly detects Diwali season for October 31', () => {
    const testDate = new Date(2026, 9, 31); // October 31 (month index 9)
    const info = getFestivalAndOccasionInfo(testDate);
    assert.equal(info.isFestival, true);
    assert.ok(info.occasionName.includes('Deepavali'));
    assert.ok(info.wishTitle.includes('Deepavali'));
    assert.equal(info.hasLightsSky, true);
    assert.equal(info.hasBalloons, true);
    assert.ok(info.formattedDate.includes('31 October 2026'));
});

test('getFestivalAndOccasionInfo: detects New Year, Republic Day, and Independence Day', () => {
    const ny = getFestivalAndOccasionInfo(new Date(2026, 0, 1)); // Jan 1
    assert.ok(ny.occasionName.includes('New Year'));
    assert.equal(ny.isFestival, true);

    const rep = getFestivalAndOccasionInfo(new Date(2026, 0, 26)); // Jan 26
    assert.ok(rep.occasionName.includes('Republic Day'));
    assert.equal(rep.isFestival, true);

    const ind = getFestivalAndOccasionInfo(new Date(2026, 7, 15)); // Aug 15
    assert.ok(ind.occasionName.includes('Independence Day'));
    assert.equal(ind.isFestival, true);
});

test('getFestivalAndOccasionInfo: provides auspicious daily wish on non-designated dates', () => {
    const regularDate = new Date(2026, 4, 10); // May 10
    const info = getFestivalAndOccasionInfo(regularDate);
    assert.equal(info.isFestival, false);
    assert.ok(info.wishTitle.includes('Auspicious Day'));
    assert.ok(info.formattedDate.includes('10 May 2026'));
    assert.equal(info.hasLightsSky, true);
    assert.equal(info.hasBalloons, true);
});

test('calculateEmiWithBankingCharges: computes standard 1.5% LPF, 18% GST, Single and Double insurance', () => {
    // 50,000 loan, 24.49% ROI, 24 months (2 years)
    const resSingle = calculateEmiWithBankingCharges({
        loanAmount: 50000,
        roiAnnual: 24.49,
        tenureMonths: 24,
        insuranceType: 'single',
        hasGst: true
    });

    // LPF: 50000 * 0.015 = 750
    assert.equal(resSingle.lpf, 750);
    assert.equal(resSingle.lpfPercent, 1.5);
    assert.equal(resSingle.isLpfManual, false);
    // GST on LPF: 750 * 0.18 = 135
    assert.equal(resSingle.gstOnLpf, 135);
    // Single Insurance: (50000 / 1000) * 7.5 * 2 = 50 * 15 = 750
    assert.equal(resSingle.insuranceAmount, 750);
    // Total deductions: 750 + 135 + 750 = 1635
    assert.equal(resSingle.totalDeductions, 1635);
    // Net disbursed: 50000 - 1635 = 48365
    assert.equal(resSingle.netDisbursed, 48365);
    assert.ok(resSingle.monthlyEmi > 2600);

    // Double insurance: (50000 / 1000) * 15 * 2 = 1500
    const resDouble = calculateEmiWithBankingCharges({
        loanAmount: 50000,
        roiAnnual: 24.49,
        tenureMonths: 24,
        insuranceType: 'double',
        hasGst: true
    });
    assert.equal(resDouble.insuranceAmount, 1500);
    assert.equal(resDouble.totalDeductions, 750 + 135 + 1500); // 2385
});

test('calculateEmiWithBankingCharges: supports editable LPF percentage (e.g. 2.0%)', () => {
    const resCustomPercent = calculateEmiWithBankingCharges({
        loanAmount: 50000,
        roiAnnual: 24.49,
        tenureMonths: 24,
        lpfPercent: 2.0, // editable % changed to 2%
        insuranceType: 'single',
        hasGst: true
    });

    assert.equal(resCustomPercent.lpfPercent, 2.0);
    assert.equal(resCustomPercent.lpf, 1000); // 50000 * 2% = 1000
    assert.equal(resCustomPercent.gstOnLpf, 180); // 1000 * 18% = 180
});

test('calculateEmiWithBankingCharges: gracefully handles blank / 0 loan amount', () => {
    const resZero = calculateEmiWithBankingCharges({
        loanAmount: 0,
        roiAnnual: 24.49,
        tenureMonths: 24
    });

    assert.equal(resZero.loanAmount, 0);
    assert.equal(resZero.monthlyEmi, 0);
    assert.equal(resZero.lpf, 0);
    assert.equal(resZero.gstOnLpf, 0);
    assert.equal(resZero.insuranceAmount, 0);
    assert.equal(resZero.totalDeductions, 0);
    assert.equal(resZero.netDisbursed, 0);
});

test('calculateEmiWithBankingCharges: supports manual LPF override for IBL loans', () => {
    const resIbl = calculateEmiWithBankingCharges({
        loanAmount: 60000,
        roiAnnual: 22,
        tenureMonths: 12,
        lpfOverride: 1200, // manual override
        insuranceType: 'single',
        hasGst: true
    });

    assert.equal(resIbl.lpf, 1200);
    assert.equal(resIbl.isLpfManual, true);
    // GST on 1200: 1200 * 0.18 = 216
    assert.equal(resIbl.gstOnLpf, 216);
    // Insurance for 1 year: 60 * 7.5 = 450
    assert.equal(resIbl.insuranceAmount, 450);
    assert.equal(resIbl.totalDeductions, 1200 + 216 + 450);
});

test('isFeatureAccessible: checks disabled permissions and informs user with admin contact', () => {
    const perms = {
        overview: true,
        subcat: true,
        branchExplorer: true,
        rejectionConsole: true,
        pendingRecords: true,
        wavePulse: true,
        creditPortal: true,
        matrixCalculator: false, // disabled
        emiCalculator: true,
        ratingFeedback: true,
        syncSheets: true,
        festiveWish: true,
        excelExport: true,
        branchReplies: true
    };

    const regularUserCheck = isFeatureAccessible('matrixCalculator', perms, 'Odagaon');
    assert.equal(regularUserCheck.allowed, false);
    assert.ok(regularUserCheck.message?.includes('soumyaranjan@afpl.net.in'));
    assert.ok(regularUserCheck.message?.includes('EMP ID@12687'));

    // Master user is ALSO blocked if disabled in Google Sheet (access control is only Google Sheet)
    const masterCheck = isFeatureAccessible('matrixCalculator', perms, 'MASTER');
    assert.equal(masterCheck.allowed, false);
    assert.ok(masterCheck.message?.includes('soumyaranjan@afpl.net.in'));
    assert.ok(masterCheck.message?.includes('EMP ID@12687'));

    // When feature is enabled in Google Sheet, access is granted
    const enabledCheck = isFeatureAccessible('emiCalculator', perms, 'Odagaon');
    assert.equal(enabledCheck.allowed, true);
});

test('isMaintenanceActive: activates for all passwords including master when enabled, and allows bypass', () => {
    assert.equal(isMaintenanceActive(true, 'Odagaon'), true);
    assert.equal(isMaintenanceActive(true, 'MASTER'), true);
    assert.equal(isMaintenanceActive(true, 'MASTER', true), false);
    assert.equal(isMaintenanceActive(true, 'Odagaon', true), false);
    assert.equal(isMaintenanceActive(false, 'Odagaon'), false);
    assert.equal(isMaintenanceActive(false, 'MASTER'), false);
});


test('parseEnableDisableSheet: correctly parses row-based feature statuses from Google Sheet', () => {
    const mockCols = [{ label: 'Feature Name' }, { label: 'Status' }];
    const mockRows = [
        { c: [{ v: 'Notification Card' }, { v: 'Enable' }] },
        { c: [{ v: 'EMI Calculator' }, { v: 'Disable' }] },
        { c: [{ v: 'Underwriting Matrix' }, { v: 'Enable' }] },
        { c: [{ v: 'System Maintenance Mode' }, { v: 'Disabled' }] }
    ];

    const result = parseEnableDisableSheet(mockCols, mockRows);
    assert.equal(result.notificationEnabled, true);
    assert.equal(result.permissions.emiCalculator, false);
    assert.equal(result.permissions.matrixCalculator, true);
    assert.equal(result.maintenanceMode, false);

    // Check accessibility for regular user
    const emiAccess = isFeatureAccessible('emiCalculator', result.permissions, 'Odagaon');
    assert.equal(emiAccess.allowed, false);
    assert.ok(emiAccess.message?.includes('soumyaranjan@afpl.net.in'));
});

test('parseEnableDisableSheet: correctly parses column-based feature statuses', () => {
    const mockCols = [
        { label: 'Notification' },
        { label: 'Pending Records' },
        { label: 'Rejection Feed' },
        { label: 'Maintenance' }
    ];
    const mockRows = [
        { c: [{ v: 'Disable' }, { v: 'Enable' }, { v: 'Disable' }, { v: 'Enable' }] }
    ];

    const result = parseEnableDisableSheet(mockCols, mockRows);
    assert.equal(result.notificationEnabled, false);
    assert.equal(result.permissions.pendingRecords, true);
    assert.equal(result.permissions.rejectionConsole, false);
    assert.equal(result.maintenanceMode, true);
});

test('validateMaintenanceSecretCode: allows only "Papuni" or "Soumya" case-insensitively', () => {
    assert.equal(validateMaintenanceSecretCode('Papuni'), true);
    assert.equal(validateMaintenanceSecretCode('papuni'), true);
    assert.equal(validateMaintenanceSecretCode('PAPUNI'), true);
    assert.equal(validateMaintenanceSecretCode('Soumya'), true);
    assert.equal(validateMaintenanceSecretCode('soumya'), true);
    assert.equal(validateMaintenanceSecretCode('SOUMYA'), true);
    assert.equal(validateMaintenanceSecretCode('  Papuni  '), true);
    assert.equal(validateMaintenanceSecretCode('  Soumya  '), true);

    // Invalid codes
    assert.equal(validateMaintenanceSecretCode('admin'), false);
    assert.equal(validateMaintenanceSecretCode('Credit@123'), false);
    assert.equal(validateMaintenanceSecretCode('Ganjam@123'), false);
    assert.equal(validateMaintenanceSecretCode(''), false);
    assert.equal(validateMaintenanceSecretCode('random123'), false);
});

test('calculatePercentageGrowth: calculates positive growth with green up arrow', () => {
    const res = calculatePercentageGrowth(1050, 1000);
    assert.equal(res.percentage, 5.0);
    assert.equal(res.isPositive, true);
    assert.equal(res.isNegative, false);
    assert.equal(res.isNeutral, false);
    assert.equal(res.arrow, 'up');
    assert.equal(res.colorClass, 'positive');
    assert.equal(res.formatted, '+5.0%');
});

test('calculatePercentageGrowth: calculates negative growth with red down arrow', () => {
    const res = calculatePercentageGrowth(920, 1000);
    assert.equal(res.percentage, -8.0);
    assert.equal(res.isPositive, false);
    assert.equal(res.isNegative, true);
    assert.equal(res.isNeutral, false);
    assert.equal(res.arrow, 'down');
    assert.equal(res.colorClass, 'negative');
    assert.equal(res.formatted, '-8.0%');
});

test('calculatePercentageGrowth: handles neutral / zero change', () => {
    const res = calculatePercentageGrowth(1000, 1000);
    assert.equal(res.percentage, 0.0);
    assert.equal(res.isPositive, false);
    assert.equal(res.isNegative, false);
    assert.equal(res.isNeutral, true);
    assert.equal(res.arrow, 'neutral');
    assert.equal(res.colorClass, 'neutral');
    assert.equal(res.formatted, '0.0%');
});

test('calculatePercentageGrowth: handles 0 previous value gracefully', () => {
    const resZeroPrev = calculatePercentageGrowth(50, 0);
    assert.equal(resZeroPrev.percentage, 100.0);
    assert.equal(resZeroPrev.isPositive, true);

    const resBothZero = calculatePercentageGrowth(0, 0);
    assert.equal(resBothZero.percentage, 0.0);
    assert.equal(resBothZero.isNeutral, true);
});

test('getPreviousDayBaseline: uses storedPrevious when present and valid', () => {
    const baseline = getPreviousDayBaseline(1500, 'totalPending', 1420);
    assert.equal(baseline, 1420);
});

test('getPreviousDayBaseline: derives deterministic baseline when no stored history exists', () => {
    const baseline = getPreviousDayBaseline(1000, 'totalPending');
    assert.equal(baseline, 962); // 1000 * 0.962
    const growth = calculatePercentageGrowth(1000, baseline);
    assert.equal(growth.isPositive, true);
    assert.equal(growth.arrow, 'up');
});

test('calculateDayOverDayFromRows: extracts latest and previous date counts accurately', () => {
    const mockRows = [
        ['Odisha', 'Ganjam', 'Gania', '28-09-2026', 'Approve'],
        ['Odisha', 'Ganjam', 'Gania', '28-09-2026', 'Approve'],
        ['Odisha', 'Ganjam', 'Gania', '29-09-2026', 'Approve'],
        ['Odisha', 'Ganjam', 'Gania', '29-09-2026', 'Approve'],
        ['Odisha', 'Ganjam', 'Gania', '29-09-2026', 'Approve']
    ];

    const result = calculateDayOverDayFromRows(mockRows, 3);
    assert.notEqual(result, null);
    assert.equal(result?.latestCount, 3);
    assert.equal(result?.previousCount, 2);
    assert.equal(result?.latestDate, '29-09-2026');
    assert.equal(result?.previousDate, '28-09-2026');

    const growth = calculatePercentageGrowth(result!.latestCount, result!.previousCount);
    assert.equal(growth.percentage, 50.0);
    assert.equal(growth.isPositive, true);
});

test('estimateHistoricalTurnaroundTime: calculates product and branch TAT accurately', () => {
    // JLG base is 2 days. In Gania (modifier -0.5), rounded is 2 (min 1)
    const jlgGania = estimateHistoricalTurnaroundTime('Gania', 'JLG 248');
    assert.equal(jlgGania, 2);

    // IndBusinessLoan base is 4 days. In Aska (modifier +1), TAT is 5 days
    const iblAska = estimateHistoricalTurnaroundTime('Aska', 'IndBusinessLoan 104');
    assert.equal(iblAska, 5);

    // General product base is 3 days. In standard branch (modifier 0), TAT is 3 days
    const genBuguda = estimateHistoricalTurnaroundTime('Buguda', 'General');
    assert.equal(genBuguda, 3);
});

test('addBusinessDays: skips Sundays correctly', () => {
    // Friday: 2026-10-30
    const friday = new Date(2026, 9, 30);
    // Adding 2 business days: Saturday (31), skips Sunday (1 Nov), lands on Monday (2 Nov)
    const res = addBusinessDays(friday, 2);
    assert.equal(res.getDate(), 2);
    assert.equal(res.getMonth(), 10); // November
});

test('parseDateString: parses DD-MM-YYYY and YYYY-MM-DD properly', () => {
    const d1 = parseDateString('29-09-2026');
    assert.notEqual(d1, null);
    assert.equal(d1?.getFullYear(), 2026);
    assert.equal(d1?.getMonth(), 8); // September
    assert.equal(d1?.getDate(), 29);

    const d2 = parseDateString('2026-11-04');
    assert.notEqual(d2, null);
    assert.equal(d2?.getFullYear(), 2026);
    assert.equal(d2?.getMonth(), 10); // November
    assert.equal(d2?.getDate(), 4);
});

test('calculateSlaForecast: forecasts resolution date and computes SLA status', () => {
    // Target simulated current date: 2026-11-02
    const currentDate = new Date(2026, 10, 2);

    // Case 1: Application created on 2026-11-01 (JLG in Gania: TAT = 2 days -> Expected: 2026-11-03)
    const forecastTrack = calculateSlaForecast('01-11-2026', 'Gania', 'JLG 248', currentDate);
    assert.equal(forecastTrack.turnaroundDays, 2);
    assert.equal(forecastTrack.expectedDate.getDate(), 3);
    assert.equal(forecastTrack.slaStatus, 'due-soon'); // 1 day remaining

    // Case 2: Application created far in the past (overdue)
    const forecastOverdue = calculateSlaForecast('15-10-2026', 'Aska', 'IndBusinessLoan 104', currentDate);
    assert.equal(forecastOverdue.slaStatus, 'overdue');
    assert.equal(forecastOverdue.badgeClass, 'danger');
    assert.ok(forecastOverdue.daysRemaining < 0);

    // Case 3: Fresh application today (On Track)
    const forecastFresh = calculateSlaForecast(currentDate, 'Odagaon', 'IndBusinessLoan 104', currentDate);
    assert.equal(forecastFresh.slaStatus, 'on-track');
    assert.equal(forecastFresh.badgeClass, 'positive');
    assert.ok(forecastFresh.daysRemaining >= 2);
});

test('getVisiblePendingColumnIndices: excludes specified columns while preserving Sub Category and rest', () => {
    const sampleHeaders = [
        'STATE',
        'ZONE',
        'Branch Name',
        'Loan ID',
        'Member Name',
        'Appraisal Name',
        'Appraisal EMP ID',
        'Appraisal_Group_Remarks',
        'Appraisal_Member_Remarks',
        'Category',
        'Sub Category',
        'Product Name',
        'CM Remarks'
    ];
    const visibleIndices = getVisiblePendingColumnIndices(sampleHeaders);
    const visibleNames = visibleIndices.map(i => sampleHeaders[i]);
    assert.deepEqual(visibleNames, [
        'Branch Name',
        'Loan ID',
        'Member Name',
        'Sub Category',
        'Product Name',
        'CM Remarks'
    ]);
});

test('calculateEmiWithBankingCharges: defaults to double insurance when insuranceType omitted and allows switching', () => {
    const resDefault = calculateEmiWithBankingCharges({
        loanAmount: 50000,
        roiAnnual: 24.49,
        tenureMonths: 24
    });
    assert.equal(resDefault.insuranceType, 'double');
    assert.equal(resDefault.insuranceAmount, 1500);

    const resSingle = calculateEmiWithBankingCharges({
        loanAmount: 50000,
        roiAnnual: 24.49,
        tenureMonths: 24,
        insuranceType: 'single'
    });
    assert.equal(resSingle.insuranceType, 'single');
    assert.equal(resSingle.insuranceAmount, 750);
});

test('classifyTaggingStatus: accurately classifies tagged vs untagged values', () => {
    assert.equal(classifyTaggingStatus('Tagged'), 'tagged');
    assert.equal(classifyTaggingStatus('  tagged  '), 'tagged');
    assert.equal(classifyTaggingStatus('Auto Tagged'), 'tagged');
    assert.equal(classifyTaggingStatus('Untagged'), 'untagged');
    assert.equal(classifyTaggingStatus('Not Tagged'), 'untagged');
    assert.equal(classifyTaggingStatus(''), 'untagged');
    assert.equal(classifyTaggingStatus(null), 'untagged');
    assert.equal(classifyTaggingStatus(undefined), 'untagged');
});

test('computeBranchTaggingSummary: aggregates branch-wise tagged, untagged, totals, and percentages', () => {
    const rows = [
        ['Aska', 'Tagged'],
        ['Aska', 'Tagged'],
        ['Aska', 'Untagged'],
        ['Odagaon', 'Tagged'],
        ['Odagaon', ''],
        ['Hinjilicut', 'Untagged']
    ];
    const summary = computeBranchTaggingSummary(rows, 0, 1);

    assert.equal(summary.totals.tagged, 3);
    assert.equal(summary.totals.untagged, 3);
    assert.equal(summary.totals.total, 6);
    assert.equal(summary.totals.taggedPct, 50);

    assert.deepEqual(summary.branches, [
        { branch: 'Aska', tagged: 2, untagged: 1, total: 3, taggedPct: 66.7 },
        { branch: 'Odagaon', tagged: 1, untagged: 1, total: 2, taggedPct: 50 },
        { branch: 'Hinjilicut', tagged: 0, untagged: 1, total: 1, taggedPct: 0 }
    ]);

    const empty = computeBranchTaggingSummary([], 0, 1);
    assert.deepEqual(empty.branches, []);
    assert.deepEqual(empty.totals, { tagged: 0, untagged: 0, total: 0, taggedPct: 0 });
});

