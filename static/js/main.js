/**
 * BigQuery Release Notes Dashboard - Frontend controller
 * Implements data retrieval, local filtering/searching, Twitter composer UI,
 * character counting (with t.co URL rules), and live tweet preview card simulation.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Application State
    let releaseNotes = [];
    let filteredNotes = [];
    let currentSearchQuery = '';
    let currentCategoryFilter = 'all';
    let selectedUpdate = null;
    let refreshLoading = false;

    // Twitter sharing parameters
    const TWITTER_CHAR_LIMIT = 280;
    const TWITTER_URL_LENGTH = 23; // Twitter shortens all URLs to 23 chars via t.co

    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');
    const categoryFilters = document.getElementById('category-filters');
    const visibleCountEl = document.getElementById('visible-count');
    const totalCountEl = document.getElementById('total-count');
    const cacheTimeLabel = document.getElementById('cache-time-label');
    
    // State Containers
    const loadingState = document.getElementById('loading-state');
    const errorState = document.getElementById('error-state');
    const emptyState = document.getElementById('empty-state');
    const notesGrid = document.getElementById('notes-grid');
    const retryBtn = document.getElementById('retry-btn');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');

    // Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCountText = document.getElementById('char-count-text');
    const progressCircle = document.getElementById('progress-circle');
    const btnInsertTags = document.getElementById('btn-insert-tags');
    const btnCopyTweet = document.getElementById('btn-copy-tweet');
    const btnSubmitTweet = document.getElementById('btn-submit-tweet');
    const tweetPreviewText = document.getElementById('tweet-preview-text');
    
    // Tab switching elements
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');

    // Initialize progress ring parameters
    const radius = progressCircle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    progressCircle.style.strokeDashoffset = circumference;

    // Initialize Lucide icons
    lucide.createIcons();

    /* ==========================================================================
       API Integration & Data Fetching
       ========================================================================== */
    
    async function fetchReleases(forceRefresh = false) {
        setLoadingState(true);
        try {
            const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch release notes.');
            }
            
            releaseNotes = data.notes;
            updateSyncLabel(data.last_fetched);
            applyFiltersAndRender();
            
            if (forceRefresh) {
                showToast('Synchronized', 'Fetched fresh release notes successfully.', 'success');
            }
        } catch (error) {
            console.error('Fetch error:', error);
            showErrorState(error.message);
        } finally {
            setLoadingState(false);
        }
    }

    function setLoadingState(isLoading) {
        refreshLoading = isLoading;
        if (isLoading) {
            refreshBtn.classList.add('loading');
            refreshBtn.querySelector('i').classList.add('loading');
            refreshBtn.disabled = true;
            
            // Show loading skeleton, hide other states
            loadingState.style.display = 'block';
            notesGrid.style.display = 'none';
            errorState.style.display = 'none';
            emptyState.style.display = 'none';
        } else {
            refreshBtn.classList.remove('loading');
            refreshBtn.querySelector('i').classList.remove('loading');
            refreshBtn.disabled = false;
            loadingState.style.display = 'none';
        }
    }

    function showErrorState(message) {
        loadingState.style.display = 'none';
        notesGrid.style.display = 'none';
        emptyState.style.display = 'none';
        
        errorState.style.display = 'block';
        document.getElementById('error-message').textContent = message;
    }

    function updateSyncLabel(isoString) {
        try {
            const date = new Date(isoString);
            const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
            cacheTimeLabel.textContent = `Synced: ${dateStr}, ${timeStr}`;
        } catch (e) {
            cacheTimeLabel.textContent = 'Synced';
        }
    }

    /* ==========================================================================
       Filtering & Searching Logic
       ========================================================================== */

    function applyFiltersAndRender() {
        filteredNotes = [];
        let totalCount = 0;
        let matchedCount = 0;

        releaseNotes.forEach(dayGroup => {
            const matchingUpdates = dayGroup.updates.filter(update => {
                totalCount++;
                
                // 1. Filter by category badge
                if (currentCategoryFilter !== 'all' && update.category !== currentCategoryFilter) {
                    return false;
                }
                
                // 2. Filter by search query text match
                if (currentSearchQuery) {
                    const query = currentSearchQuery.toLowerCase();
                    const inType = update.type.toLowerCase().includes(query);
                    const inContent = update.content_text.toLowerCase().includes(query);
                    const inDate = dayGroup.date.toLowerCase().includes(query);
                    return inType || inContent || inDate;
                }
                
                return true;
            });

            if (matchingUpdates.length > 0) {
                matchedCount += matchingUpdates.length;
                filteredNotes.push({
                    date: dayGroup.date,
                    updated: dayGroup.updated,
                    updates: matchingUpdates
                });
            }
        });

        // Update counts in UI
        totalCountEl.textContent = totalCount;
        visibleCountEl.textContent = matchedCount;

        // Render based on filter results
        if (matchedCount === 0) {
            notesGrid.style.display = 'none';
            emptyState.style.display = 'block';
        } else {
            emptyState.style.display = 'none';
            notesGrid.style.display = 'block';
            renderNotesGrid();
        }
    }

    // Escape characters to prevent regex breakages
    function escapeRegExp(string) {
        return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // Highlight search queries in code HTML safely without breaking HTML tags
    function highlightSearchText(htmlText, query) {
        if (!query) return htmlText;
        
        try {
            const escapedQuery = escapeRegExp(query);
            // Matches search query outside HTML tags
            // Uses negative lookahead (?![^<>]*>) to verify match isn't inside a tag like <a href="...">
            const regex = new RegExp(`(${escapedQuery})(?![^<>]*>)`, 'gi');
            return htmlText.replace(regex, '<mark class="highlight">$1</mark>');
        } catch (e) {
            console.error('Highlighting error', e);
            return htmlText;
        }
    }

    /* ==========================================================================
       Rendering Elements
       ========================================================================== */

    function renderNotesGrid() {
        notesGrid.innerHTML = '';

        filteredNotes.forEach(dayGroup => {
            const timelineGroup = document.createElement('div');
            timelineGroup.className = 'timeline-group';

            // Create Sticky Date Header
            const dateHeader = document.createElement('div');
            dateHeader.className = 'timeline-date-header';
            
            const dot = document.createElement('span');
            dot.className = 'timeline-dot';
            
            const h3 = document.createElement('h3');
            h3.textContent = dayGroup.date;

            dateHeader.appendChild(dot);
            dateHeader.appendChild(h3);
            timelineGroup.appendChild(dateHeader);

            // Add Cards for updates on this day
            dayGroup.updates.forEach(update => {
                const card = document.createElement('article');
                card.className = 'update-card';

                // Heading with category badge and date
                const header = document.createElement('div');
                header.className = 'update-card-header';
                
                const badge = document.createElement('span');
                badge.className = `badge badge-${update.category}`;
                badge.innerHTML = getCategoryIcon(update.category) + `<span>${update.type}</span>`;

                const meta = document.createElement('span');
                meta.className = 'update-meta';
                meta.textContent = formatIsoDateToTime(dayGroup.updated);

                header.appendChild(badge);
                header.appendChild(meta);
                card.appendChild(header);

                // Body content
                const body = document.createElement('div');
                body.className = 'update-card-content';
                
                // Apply search highlighting
                const highlightedHtml = highlightSearchText(update.content_html, currentSearchQuery);
                body.innerHTML = highlightedHtml;
                card.appendChild(body);

                // Actions panel
                const actions = document.createElement('div');
                actions.className = 'update-card-actions';

                const shareBtn = document.createElement('button');
                shareBtn.className = 'btn-card-action';
                shareBtn.innerHTML = '<i data-lucide="twitter"></i> <span>Tweet Update</span>';
                shareBtn.addEventListener('click', () => openTweetModal(update, dayGroup.date));

                actions.appendChild(shareBtn);
                card.appendChild(actions);

                timelineGroup.appendChild(card);
            });

            notesGrid.appendChild(timelineGroup);
        });

        // Re-run Lucide icons parsing for newly created DOM nodes
        lucide.createIcons();
    }

    function getCategoryIcon(category) {
        switch (category) {
            case 'feature': return '<i data-lucide="sparkles" style="width:12px; height:12px;"></i>';
            case 'changed': return '<i data-lucide="refresh-cw" style="width:12px; height:12px;"></i>';
            case 'issue': return '<i data-lucide="alert-circle" style="width:12px; height:12px;"></i>';
            default: return '<i data-lucide="info" style="width:12px; height:12px;"></i>';
        }
    }

    function formatIsoDateToTime(isoString) {
        try {
            const date = new Date(isoString);
            return date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
        } catch (e) {
            return '';
        }
    }

    /* ==========================================================================
       Twitter Integration & Composer Modal
       ========================================================================== */

    function openTweetModal(update, dateStr) {
        selectedUpdate = update;
        
        // Tab reset
        switchTab('compose');

        // Formulate smart draft tweet
        // Prefix: 📢 New #BigQuery [Feature/Issue/Change] ([Date]):
        // Suffix: \n\nRelease Notes: https://cloud.google.com/bigquery/docs/release-notes
        const prefix = `📢 BigQuery #${update.type} (${dateStr}):\n\n`;
        const suffix = `\n\nRead more: https://cloud.google.com/bigquery/docs/release-notes`;
        
        // Calculate characters remaining for the description text block
        // Remember that URLs in Twitter intent take exactly TWITTER_URL_LENGTH (23) chars
        const suffixUrlLength = TWITTER_URL_LENGTH;
        const baseStaticLength = prefix.length + "\n\nRead more: ".length + suffixUrlLength;
        const maxDescLength = TWITTER_CHAR_LIMIT - baseStaticLength - 5; // buffer for ellipsis

        let description = update.content_text;
        if (description.length > maxDescLength) {
            description = description.substring(0, maxDescLength) + '...';
        }

        const draftTweet = `${prefix}${description}${suffix}`;
        
        tweetTextarea.value = draftTweet;
        updateCharCounter();
        updateTweetPreview();

        tweetModal.classList.add('active');
        tweetTextarea.focus();
    }

    function closeTweetModal() {
        tweetModal.classList.remove('active');
        selectedUpdate = null;
    }

    function getTwitterCharLength(text) {
        // Find URLs in text and count them as exactly 23 characters
        const urlRegex = /https?:\/\/[^\s]+/g;
        let urlCount = 0;
        let textWithoutUrls = text.replace(urlRegex, () => {
            urlCount++;
            return '';
        });
        return textWithoutUrls.length + (urlCount * TWITTER_URL_LENGTH);
    }

    function setProgressRing(percent, statusClass) {
        const offset = circumference - (percent / 100) * circumference;
        progressCircle.style.strokeDashoffset = offset;
        
        // Update coloring
        if (statusClass === 'error') {
            progressCircle.style.stroke = '#ef4444'; // Red
        } else if (statusClass === 'warning') {
            progressCircle.style.stroke = '#f59e0b'; // Orange
        } else {
            progressCircle.style.stroke = '#1d9bf0'; // Twitter Blue
        }
    }

    function updateCharCounter() {
        const text = tweetTextarea.value;
        const currentLength = getTwitterCharLength(text);
        const charsLeft = TWITTER_CHAR_LIMIT - currentLength;

        charCountText.textContent = charsLeft;

        // Visual progress circle indicators
        const percent = Math.min(100, (currentLength / TWITTER_CHAR_LIMIT) * 100);
        let status = 'normal';

        if (charsLeft <= 0) {
            status = 'error';
            charCountText.className = 'error';
            btnSubmitTweet.disabled = true;
            btnSubmitTweet.style.opacity = '0.5';
        } else if (charsLeft <= 20) {
            status = 'warning';
            charCountText.className = 'warning';
            btnSubmitTweet.disabled = false;
            btnSubmitTweet.style.opacity = '1';
        } else {
            charCountText.className = '';
            btnSubmitTweet.disabled = false;
            btnSubmitTweet.style.opacity = '1';
        }

        setProgressRing(percent, status);
    }

    function updateTweetPreview() {
        const rawText = tweetTextarea.value;
        
        // Format preview text (highlight tags and URLs in preview mockup for high fidelity!)
        let formattedPreview = rawText
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/(#\w+)/g, '<span style="color: #1d9bf0;">$1</span>')
            .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" style="color: #1d9bf0; text-decoration: none;">$1</a>');

        tweetPreviewText.innerHTML = formattedPreview || '<span style="color: var(--text-muted); font-style: italic;">Write your tweet text...</span>';
    }

    // Modal Tabs logic
    function switchTab(targetTab) {
        tabBtns.forEach(btn => {
            if (btn.getAttribute('data-tab') === targetTab) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        tabPanes.forEach(pane => {
            if (pane.id === `tab-${targetTab}`) {
                pane.classList.add('active');
            } else {
                pane.classList.remove('active');
            }
        });

        if (targetTab === 'preview') {
            updateTweetPreview();
        }
    }

    /* ==========================================================================
       Toast Notification Service
       ========================================================================== */
    function showToast(title, message, type = 'info') {
        const container = document.getElementById('toast-container');
        
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        let iconName = 'info';
        if (type === 'success') iconName = 'check-circle';
        if (type === 'error') iconName = 'alert-triangle';

        toast.innerHTML = `
            <i data-lucide="${iconName}"></i>
            <div class="toast-content">
                <div class="toast-title">${title}</div>
                <div class="toast-message">${message}</div>
            </div>
        `;

        container.appendChild(toast);
        lucide.createIcons(); // Initialize the icon in toast

        // Animate out and remove
        setTimeout(() => {
            toast.classList.add('toast-out');
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 4000);
    }

    /* ==========================================================================
       Event Listeners Setup
       ========================================================================== */

    // Refresh Button Click
    refreshBtn.addEventListener('click', () => {
        if (!refreshLoading) {
            fetchReleases(true);
        }
    });

    // Retry Button Click (on Error State)
    retryBtn.addEventListener('click', () => {
        fetchReleases(true);
    });

    // Reset Filters Button Click (on Empty State)
    resetFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        currentSearchQuery = '';
        clearSearchBtn.style.display = 'none';

        // Reset category filter
        document.querySelectorAll('#category-filters .chip').forEach(c => {
            if (c.getAttribute('data-category') === 'all') {
                c.classList.add('active');
            } else {
                c.classList.remove('active');
            }
        });
        currentCategoryFilter = 'all';

        applyFiltersAndRender();
    });

    // Search Input Field input listener
    searchInput.addEventListener('input', (e) => {
        currentSearchQuery = e.target.value;
        if (currentSearchQuery) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        applyFiltersAndRender();
    });

    // Clear Search Button Click
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        currentSearchQuery = '';
        clearSearchBtn.style.display = 'none';
        applyFiltersAndRender();
    });

    // Category Filter Chips Selection
    categoryFilters.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;

        // Toggle Active styles
        document.querySelectorAll('#category-filters .chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        // Apply Filter
        currentCategoryFilter = chip.getAttribute('data-category');
        applyFiltersAndRender();
    });

    // Close Modal triggers
    closeModalBtn.addEventListener('click', closeTweetModal);
    
    // Close modal when clicking outside modal body content
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });

    // Handle typing in composer text area
    tweetTextarea.addEventListener('input', () => {
        updateCharCounter();
        updateTweetPreview();
    });

    // Insert hashtags button click
    btnInsertTags.addEventListener('click', () => {
        const hashtags = ' #GCP #BigQuery #Cloud';
        const currentText = tweetTextarea.value;
        
        if (!currentText.includes('#BigQuery')) {
            // Find a nice insertion spot before the URL
            const urlIndex = currentText.indexOf('Read more:');
            if (urlIndex !== -1) {
                tweetTextarea.value = currentText.slice(0, urlIndex) + hashtags + '\n\n' + currentText.slice(urlIndex);
            } else {
                tweetTextarea.value = currentText + hashtags;
            }
            updateCharCounter();
            updateTweetPreview();
            showToast('Hashtags Added', 'Standard hashtags appended to draft.', 'success');
        } else {
            showToast('Hashtags Present', 'Hashtags are already present in the draft.', 'info');
        }
    });

    // Copy Tweet Draft to Clipboard
    btnCopyTweet.addEventListener('click', async () => {
        const text = tweetTextarea.value;
        try {
            await navigator.clipboard.writeText(text);
            showToast('Copied to Clipboard', 'The draft tweet is ready to paste.', 'success');
        } catch (err) {
            console.error('Copy failed', err);
            showToast('Copy Failed', 'Failed to automatically write to clipboard.', 'error');
        }
    });

    // Share on X Web Intent trigger
    btnSubmitTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        const currentLength = getTwitterCharLength(text);
        
        if (currentLength > TWITTER_CHAR_LIMIT) {
            showToast('Tweet Too Long', 'Please shorten your tweet to fit X guidelines (280 chars).', 'error');
            return;
        }

        const encodedText = encodeURIComponent(text);
        const shareUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        
        window.open(shareUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
        showToast('X Intent Launched', 'Tweet composer opened in a new tab.', 'success');
        closeTweetModal();
    });

    // Modal tabs handler
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            switchTab(targetTab);
        });
    });

    /* ==========================================================================
       App Initialization
       ========================================================================== */
    fetchReleases();
});
