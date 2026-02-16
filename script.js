document.addEventListener('DOMContentLoaded', () => {
    // State
    let rawData = [];
    let filteredData = [];
    let filters = {
        years: [],
        industries: [],
        sponsors: []
    };
    let countsCache = {
        industry: {},
        sponsor: {}
    };
    
    // UI Elements
    const elements = {
        yearFilters: document.getElementById('year-filters'),
        industryFilters: document.getElementById('industry-filters'),
        sponsorFilters: document.getElementById('sponsor-filters'),
        totalRecords: document.getElementById('total-records'),
        statsContainer: document.getElementById('stats-container'),
        metricSelect: document.getElementById('metric-select'),
        statsTableBody: document.getElementById('stats-table-body'),
        industrySearch: document.getElementById('industry-search'),
        sponsorSearch: document.getElementById('sponsor-search'),
        menuBtn: document.getElementById('menu-btn'),
        sidebar: document.getElementById('sidebar'),
        overlay: document.getElementById('overlay')
    };

    // Charts
    let trendChart = null;
    let boxChart = null;
    let industryChart = null;
    let histogramChart = null;
    let sponsorChart = null;

    // Metrics Config
    const metrics = {
        company_total_rounds: { label: "公司总轮次", color: "indigo", desc: "反映审核往返深度" },
        interval_days: { label: "问询间隔(天)", color: "green", desc: "轮次之间的平均间隔天数" },
        quant_density: { label: "回复定量密度", color: "purple", desc: "回复文本中量化字符占比" },
        question_count: { label: "问题数量", color: "red", desc: "衡量问询覆盖广度与细化程度" },
        text_similarity: { label: "文本相似度", color: "orange", desc: "衡量不同轮次回复内容的重复程度" },
        question_similarity: { label: "问题相似度", color: "teal", desc: "衡量不同轮次问题结构的相似程度" }
    };

    // 1. Load Data
    fetch('data.csv')
        .then(response => response.text())
        .then(csvText => {
            Papa.parse(csvText, {
                header: true,
                dynamicTyping: true,
                skipEmptyLines: true,
                complete: (results) => {
                    rawData = results.data;
                    initFilters();
                    updateData();
                    initTable();
                }
            });
        })
        .catch(err => console.error("Error loading CSV:", err));

    // 2. Filters Logic
    function initFilters() {
        // Compute Counts
        countsCache.industry = rawData.reduce((acc, d) => { if(d.industry) acc[d.industry] = (acc[d.industry]||0)+1; return acc; }, {});
        countsCache.sponsor = rawData.reduce((acc, d) => { if(d.sponsor) acc[d.sponsor] = (acc[d.sponsor]||0)+1; return acc; }, {});

        // Extract unique values & Sort by Count Descending
        const uniqueYears = [...new Set(rawData.map(d => d.year).filter(y => y))].sort();
        const uniqueIndustries = Object.keys(countsCache.industry).sort((a, b) => countsCache.industry[b] - countsCache.industry[a]);
        const uniqueSponsors = Object.keys(countsCache.sponsor).sort((a, b) => countsCache.sponsor[b] - countsCache.sponsor[a]);

        // Populate Years (Checkboxes)
        renderCheckboxes(elements.yearFilters, uniqueYears, 'year', true);
        
        // Populate Industries (Checkboxes with Search)
        renderCheckboxes(elements.industryFilters, uniqueIndustries, 'industry', true, countsCache.industry);
        
        // Populate Sponsors (Checkboxes with Search)
        renderCheckboxes(elements.sponsorFilters, uniqueSponsors, 'sponsor', true, countsCache.sponsor);

        // Set initial state
        filters.years = uniqueYears;
        filters.industries = uniqueIndustries;
        filters.sponsors = uniqueSponsors;

        // Event Listeners for Filter Changes
        setupFilterListeners();
    }

    function renderCheckboxes(container, items, type, checked = true, countsMap = null) {
        container.innerHTML = items.map(item => {
            const countDisplay = countsMap ? `<span class="text-gray-400 text-xs ml-auto font-mono bg-gray-100 px-1 rounded">${countsMap[item]}</span>` : '';
            const countVal = countsMap ? countsMap[item] : 0;
            return `
            <label class="flex items-center space-x-2 p-1 hover:bg-blue-50 rounded cursor-pointer w-full">
                <input type="checkbox" class="form-checkbox h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 filter-checkbox shrink-0" 
                    data-type="${type}" value="${item}" data-count="${countVal}" ${checked ? 'checked' : ''}>
                <span class="text-xs truncate flex-1" title="${item}">${item}</span>
                ${countDisplay}
            </label>
        `}).join('');
    }

    function setupFilterListeners() {
        // Generic checkbox change
        document.addEventListener('change', (e) => {
            if (e.target.classList.contains('filter-checkbox')) {
                const type = e.target.dataset.type;
                const value = type === 'year' ? parseInt(e.target.value) : e.target.value;
                
                if (e.target.checked) {
                    if (type === 'year') filters.years.push(value);
                    if (type === 'industry') filters.industries.push(value);
                    if (type === 'sponsor') filters.sponsors.push(value);
                } else {
                    if (type === 'year') filters.years = filters.years.filter(x => x !== value);
                    if (type === 'industry') filters.industries = filters.industries.filter(x => x !== value);
                    if (type === 'sponsor') filters.sponsors = filters.sponsors.filter(x => x !== value);
                }
                updateData();
            }
        });

        // Search inputs
        elements.industrySearch.addEventListener('input', (e) => filterList(elements.industryFilters, e.target.value));
        elements.sponsorSearch.addEventListener('input', (e) => filterList(elements.sponsorFilters, e.target.value));

        // Select All / Clear buttons
        ['year', 'industry', 'sponsor'].forEach(type => {
            const selectId = type === 'industry' ? 'select-all-industries' : (type === 'sponsor' ? 'select-all-sponsors' : 'select-all-years');
            const clearId = type === 'industry' ? 'clear-industries' : (type === 'sponsor' ? 'clear-sponsors' : 'clear-years');
            
            const selectBtn = document.getElementById(selectId);
            const clearBtn = document.getElementById(clearId);

            if (selectBtn) selectBtn.addEventListener('click', () => selectAllFilter(type));
            if (clearBtn) clearBtn.addEventListener('click', () => clearAllFilter(type));
        });

        // Min Count Selection Logic
        document.getElementById('btn-industry-min').addEventListener('click', () => applyMinCountSelection('industry'));
        document.getElementById('btn-sponsor-min').addEventListener('click', () => applyMinCountSelection('sponsor'));

        // Metric Select
        elements.metricSelect.addEventListener('change', () => {
            renderCharts();
            renderDescriptiveStats();
        });
    }

    function applyMinCountSelection(type) {
        const inputId = type === 'industry' ? 'industry-min-count' : 'sponsor-min-count';
        const container = type === 'industry' ? elements.industryFilters : elements.sponsorFilters;
        const minCount = parseInt(document.getElementById(inputId).value) || 1;

        const checkboxes = container.querySelectorAll('input[type="checkbox"]');
        let newSelection = [];

        checkboxes.forEach(cb => {
            const count = parseInt(cb.dataset.count) || 0;
            const isMatch = count >= minCount;
            cb.checked = isMatch;
            if (isMatch) newSelection.push(cb.value);
        });

        // Update State
        if (type === 'industry') filters.industries = newSelection;
        if (type === 'sponsor') filters.sponsors = newSelection;

        updateData();
    }

    function filterList(container, text) {
        const labels = container.querySelectorAll('label');
        text = text.toLowerCase();
        labels.forEach(label => {
            const span = label.querySelector('span:nth-child(2)').innerText.toLowerCase(); // Select the name span
            label.style.display = span.includes(text) ? 'flex' : 'none';
        });
    }

    function selectAllFilter(type) {
        let container, allItems;
        if (type === 'year') {
            container = elements.yearFilters;
            allItems = [...new Set(rawData.map(d => d.year).filter(y => y))].sort();
            filters.years = allItems;
        } else if (type === 'industry') {
            container = elements.industryFilters;
            allItems = Object.keys(countsCache.industry).sort((a, b) => countsCache.industry[b] - countsCache.industry[a]);
            filters.industries = allItems;
        } else if (type === 'sponsor') {
            container = elements.sponsorFilters;
            allItems = Object.keys(countsCache.sponsor).sort((a, b) => countsCache.sponsor[b] - countsCache.sponsor[a]);
            filters.sponsors = allItems;
        }
        
        // Re-check all checkboxes
        const checkboxes = container.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(cb => cb.checked = true);
        
        updateData();
    }

    function clearAllFilter(type) {
        let container;
        if (type === 'year') {
            container = elements.yearFilters;
            filters.years = [];
        } else if (type === 'industry') {
            container = elements.industryFilters;
            filters.industries = [];
        } else if (type === 'sponsor') {
            container = elements.sponsorFilters;
            filters.sponsors = [];
        }
        
        // Uncheck all checkboxes
        const checkboxes = container.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(cb => cb.checked = false);
        
        updateData();
    }

    // 3. Update Data Logic
    function updateData() {
        // Year Logic Change: If years filter is empty, it means NO years selected -> NO data shown.
        // This is different from Industry/Sponsor which treat empty as "Select All".
        const hasSelectedYears = filters.years.length > 0;
        
        // Industry/Sponsor: Empty means "All" (ignore filter)
        const ignoreIndustries = filters.industries.length === 0;
        const ignoreSponsors = filters.sponsors.length === 0;

        filteredData = rawData.filter(d => 
            (hasSelectedYears && filters.years.includes(d.year)) && // Strict check for years
            (ignoreIndustries || filters.industries.includes(d.industry)) &&
            (ignoreSponsors || filters.sponsors.includes(d.sponsor))
        );

        elements.totalRecords.innerText = filteredData.length;

        renderStatsCards();
        renderDescriptiveStats(); // New function call
        renderCharts();
        renderStatsTable();
        if (window.table) window.table.setData(filteredData);
    }

    // 4. Render UI Components
    function renderDescriptiveStats() {
        const panel = document.getElementById('desc-stats-panel');
        if (!panel) return;
        
        // Show panel
        panel.classList.remove('hidden');

        // 1. Count
        const count = filteredData.length;
        document.getElementById('stat-count').innerText = count;

        // 2. Selected Metric Stats
        const selectedMetric = elements.metricSelect.value;
        const metricConfig = metrics[selectedMetric];
        
        // Update metric name and description
        document.getElementById('stat-metric-name').innerHTML = `
            <span class="font-bold text-gray-700">当前指标: ${metricConfig.label}</span>
            <span class="mx-2 text-gray-300">|</span>
            <span class="text-gray-500 italic">${metricConfig.desc || ''}</span>
        `;

        if (count === 0) {
            ['mean', 'median', 'std', 'min', 'max'].forEach(id => {
                document.getElementById(`stat-${id}`).innerText = '-';
            });
            return;
        }

        const values = filteredData.map(d => d[selectedMetric]).filter(v => v != null && v >= 0).sort((a, b) => a - b);
        
        if (values.length === 0) {
             ['mean', 'median', 'std', 'min', 'max'].forEach(id => {
                document.getElementById(`stat-${id}`).innerText = '-';
            });
            return;
        }

        // Calculations
        const sum = values.reduce((a, b) => a + b, 0);
        const mean = sum / values.length;
        const min = values[0];
        const max = values[values.length - 1];
        
        // Median
        let median;
        const mid = Math.floor(values.length / 2);
        if (values.length % 2 === 0) {
            median = (values[mid - 1] + values[mid]) / 2;
        } else {
            median = values[mid];
        }

        // Std Dev
        const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
        const std = Math.sqrt(variance);

        // Update UI
        document.getElementById('stat-mean').innerText = mean.toFixed(2);
        document.getElementById('stat-median').innerText = median.toFixed(2);
        document.getElementById('stat-std').innerText = std.toFixed(2);
        document.getElementById('stat-min').innerText = min.toFixed(2);
        document.getElementById('stat-max').innerText = max.toFixed(2);
    }

    function renderStatsCards() {
        if (!elements.statsContainer) return; // Guard clause if element removed

        elements.statsContainer.innerHTML = Object.keys(metrics).map(key => {
            const values = filteredData.map(d => d[key]).filter(v => v != null && v >= 0);
            const mean = values.length ? (values.reduce((a, b) => a + b, 0) / values.length) : 0;
            const config = metrics[key];
            
            return `
                <div class="bg-white rounded-lg border border-gray-200 p-4 flex flex-col items-center justify-center shadow-sm hover:shadow-md transition-shadow">
                    <span class="text-xs text-gray-500 uppercase tracking-wide font-semibold mb-1">${config.label}</span>
                    <span class="text-2xl font-bold text-${config.color}-600">${mean.toFixed(2)}</span>
                </div>
            `;
        }).join('');
    }

    function renderCharts() {
        const selectedMetric = elements.metricSelect.value;
        const metricConfig = metrics[selectedMetric];
        
        // Prepare Data: Group by Year
        const years = [...new Set(filteredData.map(d => d.year))].sort((a, b) => a - b);
        const groupedData = {};
        years.forEach(y => groupedData[y] = []);
        
        filteredData.forEach(d => {
            if (d[selectedMetric] != null && d[selectedMetric] >= 0 && groupedData[d.year]) {
                groupedData[d.year].push(d[selectedMetric]);
            }
        });

        const means = years.map(y => {
            const vals = groupedData[y];
            return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        });

        // Calculate Standard Deviation for Error Bars
        const stds = years.map((y, i) => {
            const vals = groupedData[y];
            if (!vals.length) return 0;
            const mean = means[i];
            const variance = vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / vals.length;
            return Math.sqrt(variance);
        });

        // 1. Trend Chart (Line with Error Bands)
        const ctxTrend = document.getElementById('trendChart').getContext('2d');
        if (trendChart) trendChart.destroy();

        trendChart = new Chart(ctxTrend, {
            type: 'line',
            data: {
                labels: years,
                datasets: [
                    {
                        label: `${metricConfig.label} (均值)`,
                        data: means,
                        borderColor: 'rgb(37, 99, 235)', // Blue-600
                        backgroundColor: 'rgba(37, 99, 235, 0.1)',
                        borderWidth: 3,
                        tension: 0.3,
                        pointRadius: 4,
                        fill: false,
                        spanGaps: true
                    },
                    // Standard Deviation Band (Upper)
                    {
                        label: 'Upper Std',
                        data: means.map((m, i) => m !== null && stds[i] !== undefined ? m + stds[i] : null),
                        borderColor: 'transparent',
                        backgroundColor: 'rgba(200, 200, 200, 0.2)',
                        fill: '+1', // Fill to next dataset (Lower Std)
                        pointRadius: 0,
                        spanGaps: true
                    },
                    // Standard Deviation Band (Lower)
                    {
                        label: 'Lower Std',
                        data: means.map((m, i) => m !== null && stds[i] !== undefined ? m - stds[i] : null),
                        borderColor: 'transparent',
                        backgroundColor: 'transparent',
                        fill: false,
                        pointRadius: 0,
                        spanGaps: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true, labels: { filter: (item) => item.text.includes('均值') } },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                if (context.dataset.label.includes('Std')) return '';
                                return `${context.dataset.label}: ${context.raw.toFixed(3)}`;
                            }
                        }
                    }
                },
                scales: {
                    y: { beginAtZero: false, title: { display: true, text: metricConfig.label } }
                }
            }
        });

        // 2. Box Plot (Simplified using Bar Chart for min/max/avg visualization or scatter)
        // Chart.js boxplot requires a plugin. Let's use a scatter plot distribution for simplicity 
        // or just a bar chart of counts.
        // Better: Grouped Bar chart of counts per year to show sample size context.
        const ctxBox = document.getElementById('boxChart').getContext('2d');
        if (boxChart) boxChart.destroy();
        
        // Distribution Scatter: X=Year (jittered), Y=Value
        const scatterData = [];
        filteredData.forEach(d => {
            if (d[selectedMetric] != null && d[selectedMetric] >= 0) {
                // Add slight jitter to X
                const jitter = (Math.random() - 0.5) * 0.3;
                scatterData.push({ x: d.year + jitter, y: d[selectedMetric] });
            }
        });

        boxChart = new Chart(ctxBox, {
            type: 'scatter',
            data: {
                datasets: [{
                    label: '个股数据点',
                    data: scatterData,
                    backgroundColor: 'rgba(16, 185, 129, 0.5)', // Emerald-500
                    borderColor: 'rgba(16, 185, 129, 1)',
                    borderWidth: 1,
                    pointRadius: 3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { 
                        type: 'linear', 
                        position: 'bottom',
                        ticks: { stepSize: 1, callback: (val) => val % 1 === 0 ? val : '' },
                        title: { display: true, text: '年份' }
                    }
                },
                plugins: {
                    tooltip: {
                        callbacks: {
                            label: (ctx) => `Year: ${Math.round(ctx.raw.x)}, Value: ${ctx.raw.y}`
                        }
                    }
                }
            }
        });

        // 3. Industry Bar Chart (Top 10)
        const industryGroups = {};
        filteredData.forEach(d => {
            if (!industryGroups[d.industry]) industryGroups[d.industry] = [];
            if (d[selectedMetric] != null && d[selectedMetric] >= 0) industryGroups[d.industry].push(d[selectedMetric]);
        });

        const industryLabels = Object.keys(industryGroups);
        const industryMeans = industryLabels.map(ind => {
            const vals = industryGroups[ind];
            return {
                label: ind,
                mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0,
                count: vals.length
            };
        }).sort((a, b) => b.mean - a.mean).slice(0, 10); // Top 10

        const ctxInd = document.getElementById('industryChart').getContext('2d');
        if (industryChart) industryChart.destroy();

        industryChart = new Chart(ctxInd, {
            type: 'bar',
            data: {
                labels: industryMeans.map(i => i.label.length > 8 ? i.label.substring(0,8)+'...' : i.label),
                datasets: [{
                    label: '行业均值',
                    data: industryMeans.map(i => i.mean),
                    backgroundColor: 'rgba(139, 92, 246, 0.7)', // Violet-500
                    borderColor: 'rgba(139, 92, 246, 1)',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: {
                    legend: { display: false }
                }
            }
        });

        // 4. Histogram Chart (Distribution of Metric Values)
        const ctxHist = document.getElementById('histogramChart').getContext('2d');
        if (histogramChart) histogramChart.destroy();

        const allValues = filteredData.map(d => d[selectedMetric]).filter(v => v != null);
        
        // Calculate bins
        let binLabels = [];
        let bins = [];

        if (allValues.length > 0) {
            const binCount = 10;
            const minVal = Math.min(...allValues);
            const maxVal = Math.max(...allValues);
            // Handle case where all values are the same
            const binWidth = maxVal === minVal ? 1 : (maxVal - minVal) / binCount;
            
            bins = Array(binCount).fill(0);
            
            for(let i=0; i<binCount; i++) {
                const start = minVal + i*binWidth;
                const end = start + binWidth;
                binLabels.push(`${start.toFixed(2)} - ${end.toFixed(2)}`);
            }

            allValues.forEach(v => {
                const binIndex = Math.min(Math.floor((v - minVal) / binWidth), binCount - 1);
                if(binIndex >= 0) bins[binIndex]++;
            });
        }

        histogramChart = new Chart(ctxHist, {
            type: 'bar',
            data: {
                labels: binLabels,
                datasets: [{
                    label: '频数',
                    data: bins,
                    backgroundColor: 'rgba(59, 130, 246, 0.7)', // Blue-500
                    borderColor: 'rgba(59, 130, 246, 1)',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: (items) => `区间: ${items[0].label}`
                        }
                    }
                },
                scales: {
                    x: { display: false }, // Hide x labels if too crowded
                    y: { title: { display: true, text: '公司数量' } }
                }
            }
        });

        // 5. Sponsor Bar Chart (Top 10)
        const sponsorGroups = {};
        filteredData.forEach(d => {
            if (d.sponsor) {
                if (!sponsorGroups[d.sponsor]) sponsorGroups[d.sponsor] = [];
                if (d[selectedMetric] != null) sponsorGroups[d.sponsor].push(d[selectedMetric]);
            }
        });

        const sponsorLabels = Object.keys(sponsorGroups);
        const sponsorMeans = sponsorLabels.map(sp => {
            const vals = sponsorGroups[sp];
            return {
                label: sp,
                mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0,
                count: vals.length
            };
        }).sort((a, b) => b.mean - a.mean).slice(0, 10); // Top 10

        const ctxSpon = document.getElementById('sponsorChart').getContext('2d');
        if (sponsorChart) sponsorChart.destroy();

        sponsorChart = new Chart(ctxSpon, {
            type: 'bar',
            data: {
                labels: sponsorMeans.map(i => i.label.length > 8 ? i.label.substring(0,8)+'...' : i.label),
                datasets: [{
                    label: '机构均值',
                    data: sponsorMeans.map(i => i.mean),
                    backgroundColor: 'rgba(236, 72, 153, 0.7)', // Pink-500
                    borderColor: 'rgba(236, 72, 153, 1)',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }

    function renderStatsTable() {
        // Implement Spearman Rank Correlation
        const tableRows = Object.keys(metrics).map(key => {
            const dataPoints = filteredData
                .filter(d => d.year != null && d[key] != null)
                .map(d => ({ x: d.year, y: d[key] }));
            
            if (dataPoints.length < 5) return null;

            const n = dataPoints.length;
            const x = dataPoints.map(p => p.x);
            const y = dataPoints.map(p => p.y);

            // Spearman Rho
            const rho = spearmanCorrelation(x, y);
            
            // Kendall Tau (simplified approximation or skip if too slow, let's use Spearman primarily)
            // t-statistic for Spearman
            const t = rho * Math.sqrt((n - 2) / (1 - rho * rho));
            const df = n - 2;
            // Approximate p-value for t-distribution (two-tailed)
            // Note: simple approximation
            const pVal = tDistributionPValue(Math.abs(t), df);

            const isSignificant = pVal < 0.05;
            const trend = rho > 0 ? "上升" : "下降";

            return `
                <tr class="${isSignificant ? 'bg-red-50' : ''}">
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${metrics[key].label}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">${rho.toFixed(3)}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm ${isSignificant ? 'text-red-600 font-bold' : 'text-gray-500'}">${pVal.toFixed(4)}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">-</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">-</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        ${isSignificant ? `<span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-${rho > 0 ? 'red' : 'green'}-100 text-${rho > 0 ? 'red' : 'green'}-800">${trend}</span>` : '无显著趋势'}
                    </td>
                </tr>
            `;
        }).filter(row => row !== null).join('');

        elements.statsTableBody.innerHTML = tableRows || '<tr><td colspan="6" class="px-6 py-4 text-center text-gray-500">数据不足</td></tr>';
    }

    // 5. Statistics Utils
    function spearmanCorrelation(x, y) {
        const rankX = getRanks(x);
        const rankY = getRanks(y);
        const n = x.length;
        
        let d2Sum = 0;
        for (let i = 0; i < n; i++) {
            d2Sum += Math.pow(rankX[i] - rankY[i], 2);
        }
        return 1 - (6 * d2Sum) / (n * (n * n - 1));
    }

    function getRanks(arr) {
        const sorted = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
        const ranks = new Array(arr.length);
        
        for (let i = 0; i < sorted.length; i++) {
            // Handle ties: average rank
            let j = i;
            while (j < sorted.length - 1 && sorted[j].v === sorted[j + 1].v) {
                j++;
            }
            const rank = (i + j + 2) / 2; // +1 for 1-based index
            for (let k = i; k <= j; k++) {
                ranks[sorted[k].i] = rank;
            }
            i = j;
        }
        return ranks;
    }

    // T-distribution P-value approximation (Two-tailed)
    function tDistributionPValue(t, df) {
        // Very rough approximation for visualization purposes in JS
        // Using Gaussian approximation for large N, which is typical here
        // For accurate p-values, need a proper stats library like jStat
        // But let's try a simple standard normal approximation Z-test if N > 30
        if (df <= 0) return 1.0;
        // Z-score approximation
        const z = t; 
        // Standard normal CDF
        const p = 2 * (1 - cdfNormal(Math.abs(z)));
        return p;
    }
    
    function cdfNormal(x) {
        return (1.0 + erf(x / Math.sqrt(2.0))) / 2.0;
    }

    function erf(x) {
        // Save the sign of x
        var sign = (x >= 0) ? 1 : -1;
        x = Math.abs(x);
      
        // Constants
        var a1 =  0.254829592;
        var a2 = -0.284496736;
        var a3 =  1.421413741;
        var a4 = -1.453152027;
        var a5 =  1.061405429;
        var p  =  0.3275911;
      
        // A&S formula 7.1.26
        var t = 1.0 / (1.0 + p*x);
        var y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
        return sign * y; // erf(-x) = -erf(x);
    }

    // 6. Data Table
    function initTable() {
        if (window.table) return;
        
        window.table = new Tabulator("#data-table", {
            data: filteredData,
            layout: "fitColumns",
            pagination: "local",
            paginationSize: 20,
            columns: [
                { title: "公司", field: "company", frozen: true },
                { title: "年份", field: "year", width: 70, sorter: "number" },
                { title: "行业", field: "industry" },
                { title: "总轮次", field: "company_total_rounds", sorter: "number", width: 80 },
                { title: "间隔(天)", field: "interval_days", sorter: "number", width: 90, formatter: "money", formatterParams: { precision: 1 } },
                { title: "定量密度", field: "quant_density", sorter: "number", width: 90, formatter: "money", formatterParams: { precision: 3 } },
                { title: "问题数", field: "question_count", sorter: "number", width: 80 },
                { title: "文本相似", field: "text_similarity", sorter: "number", width: 90, formatter: "money", formatterParams: { precision: 3 } },
                { title: "保荐机构", field: "sponsor" }
            ],
        });
    }

    // 7. Tabs Logic
    const tabs = document.querySelectorAll('#tabs-nav button');
    const contents = document.querySelectorAll('.tab-content');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Remove active classes
            tabs.forEach(t => {
                t.classList.remove('text-blue-600', 'border-blue-600');
                t.classList.add('text-gray-500', 'border-transparent');
            });
            contents.forEach(c => c.classList.add('hidden'));

            // Add active classes
            tab.classList.add('text-blue-600', 'border-blue-600');
            tab.classList.remove('text-gray-500', 'border-transparent');
            
            // Show content
            const target = tab.dataset.target;
            document.getElementById(target).classList.remove('hidden');
        });
    });

    // Mobile Menu
    elements.menuBtn.addEventListener('click', () => {
        elements.sidebar.classList.toggle('open');
        elements.overlay.classList.toggle('hidden');
    });

    elements.overlay.addEventListener('click', () => {
        elements.sidebar.classList.remove('open');
        elements.overlay.classList.add('hidden');
    });
});
