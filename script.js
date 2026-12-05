// Shri Anjaneya Woodworks — Interactive Behaviors & Supabase Sync

document.addEventListener('DOMContentLoaded', async () => {
  // 1. Dynamic footer year
  const yearEl = document.getElementById('currentYear');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // 2. Sticky header elevation on scroll
  const header = document.querySelector('.site-header');
  const onScroll = () => {
    if (!header) return;
    header.classList.toggle('scrolled', window.scrollY > 12);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // 3. Mobile navigation drawer
  const menuToggle = document.getElementById('mobileMenuToggle');
  const mobileNav = document.getElementById('mobileNav');

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', () => {
      const isOpen = !mobileNav.hasAttribute('hidden');
      if (isOpen) {
        mobileNav.setAttribute('hidden', '');
        menuToggle.setAttribute('aria-expanded', 'false');
      } else {
        mobileNav.removeAttribute('hidden');
        menuToggle.setAttribute('aria-expanded', 'true');
      }
    });

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileNav.setAttribute('hidden', '');
        menuToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // 4. Service card "Inquire ->" links & URL ?type= pre-select project type in quote form
  const projectTypeSelect = document.getElementById('projectType');
  const urlParams = new URLSearchParams(window.location.search);
  const preselectedType = urlParams.get('type');
  if (projectTypeSelect && preselectedType) {
    const hasMatch = Array.from(projectTypeSelect.options).some(
      (opt) => opt.value === preselectedType
    );
    if (hasMatch) {
      projectTypeSelect.value = preselectedType;
    }
  }

  document.querySelectorAll('.service-link[data-project-type]').forEach((link) => {
    link.addEventListener('click', () => {
      const chosenType = link.getAttribute('data-project-type');
      if (projectTypeSelect && chosenType) {
        projectTypeSelect.value = chosenType;
      }
    });
  });

  // =========================================================================
  // Shared Config, Supabase Client & Local Fallback Data Layer
  // =========================================================================
  const CONFIG = window.SHRI_ANJANEYA_CONFIG || {};
  const STORAGE_BUCKET = CONFIG.STORAGE_BUCKET || 'woodworks-media';
  const SHOP_WHATSAPP = CONFIG.SHOP_WHATSAPP || '919949279918';
  const UPLOADED_WORKS_KEY = 'shriAnjaneyaUploadedWorks_v1';
  const QUOTE_REQUESTS_KEY = 'shriAnjaneyaQuoteRequests_v1';

  const RAW_SUPABASE_URL = (CONFIG.SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');

  const isSupabaseConfigured = Boolean(
    RAW_SUPABASE_URL &&
      CONFIG.SUPABASE_ANON_KEY &&
      window.supabase &&
      typeof window.supabase.createClient === 'function'
  );

  const supabaseClient = isSupabaseConfigured
    ? window.supabase.createClient(RAW_SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY)
    : null;

  const CATEGORY_MAP = {
    'doors-beds': {
      worksGroup: 'doors-beds',
      worksLabel: 'Doors & Cots/Beds',
      portfolioCategory: 'doors-beds',
      portfolioLabel: 'Doors & Beds',
      quoteType: 'Main Doors & Window Frames'
    },
    'tables-chairs': {
      worksGroup: 'tables-chairs',
      worksLabel: 'Tables & Chairs',
      portfolioCategory: 'dining-tables',
      portfolioLabel: 'Dining Tables',
      quoteType: 'Tables, Chairs & Beds'
    },
    'kitchen-cabinetry': {
      worksGroup: 'kitchen-cabinetry',
      worksLabel: 'Kitchens & Cabinetry',
      portfolioCategory: 'cabinetry',
      portfolioLabel: 'Cabinetry',
      quoteType: 'Kitchen Cabinetry & Wardrobes'
    },
    'house-woodwork': {
      worksGroup: 'house-woodwork',
      worksLabel: 'House Woodwork & Repair',
      portfolioCategory: 'custom-builtins',
      portfolioLabel: 'Custom Built-ins',
      quoteType: 'All Types of House Woodwork'
    }
  };

  const loadLocalWorks = () => {
    try {
      const raw = localStorage.getItem(UPLOADED_WORKS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveLocalWorks = (works) => {
    localStorage.setItem(UPLOADED_WORKS_KEY, JSON.stringify(works));
  };

  const loadLocalQuotes = () => {
    try {
      const raw = localStorage.getItem(QUOTE_REQUESTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveLocalQuotes = (quotes) => {
    localStorage.setItem(QUOTE_REQUESTS_KEY, JSON.stringify(quotes));
  };

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const compressImage = (file, maxWidth = 1100, quality = 0.82) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const targetW = Math.round(img.width * scale);
          const targetH = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error('Image compression failed'));
                return;
              }
              resolve({ blob, dataUrl });
            },
            'image/jpeg',
            quality
          );
        };
        img.onerror = () => reject(new Error('Could not process image'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });

  const uploadFileToSupabaseStorage = async (folder, fileOrBlob, originalName, contentType) => {
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniquePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
    const { error } = await supabaseClient.storage
      .from(STORAGE_BUCKET)
      .upload(uniquePath, fileOrBlob, {
        contentType: contentType || 'image/jpeg',
        upsert: false
      });

    if (error) throw error;

    const { data } = supabaseClient.storage.from(STORAGE_BUCKET).getPublicUrl(uniquePath);
    return data.publicUrl;
  };

  const fetchUploadedWorks = async () => {
    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('uploaded_works')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && Array.isArray(data)) {
        return data.map((row) => ({
          id: row.id,
          title: row.title,
          category: row.category,
          wood: row.wood,
          timeline: row.timeline || '3–4 Weeks',
          dimensions: row.dimensions || 'Custom Fit',
          finish: row.finish || 'Natural Wood Polish',
          description: row.description || '',
          images: Array.isArray(row.images) ? row.images : []
        }));
      }
      return [];
    }
    return loadLocalWorks();
  };

  const createUploadedWork = async (workInput, imageFiles) => {
    if (supabaseClient) {
      const uploadedUrls = await Promise.all(
        imageFiles.map(async (file, idx) => {
          const { blob } = await compressImage(file);
          const jpgName = file.name.replace(/\.[^.]+$/, '') + `_${idx + 1}.jpg`;
          return uploadFileToSupabaseStorage('works', blob, jpgName, 'image/jpeg');
        })
      );

      const { data, error } = await supabaseClient
        .from('uploaded_works')
        .insert([
          {
            title: workInput.title,
            category: workInput.category,
            wood: workInput.wood,
            timeline: workInput.timeline,
            dimensions: workInput.dimensions,
            finish: workInput.finish,
            description: workInput.description,
            images: uploadedUrls
          }
        ])
        .select()
        .single();

      if (error) throw error;
      return { ...workInput, id: data.id, images: uploadedUrls };
    }

    const compressedDataUrls = await Promise.all(
      imageFiles.map(async (file) => (await compressImage(file, 1000, 0.8)).dataUrl)
    );
    const newWork = {
      id: `work-${Date.now()}`,
      ...workInput,
      images: compressedDataUrls
    };
    const existing = loadLocalWorks();
    existing.push(newWork);
    saveLocalWorks(existing);
    return newWork;
  };

  const deleteUploadedWork = async (work) => {
    if (supabaseClient) {
      const { error } = await supabaseClient.from('uploaded_works').delete().eq('id', work.id);
      if (error) throw error;

      // Best-effort cleanup of stored images in the bucket
      const paths = (work.images || [])
        .map((url) => {
          const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
          const idx = typeof url === 'string' ? url.indexOf(marker) : -1;
          return idx >= 0 ? decodeURIComponent(url.slice(idx + marker.length)) : null;
        })
        .filter(Boolean);
      if (paths.length > 0) {
        await supabaseClient.storage.from(STORAGE_BUCKET).remove(paths).catch(() => {});
      }
      return;
    }

    const remaining = loadLocalWorks().filter((item) => item.id !== work.id);
    saveLocalWorks(remaining);
  };

  const submitQuoteRecord = async (quoteInput, attachmentFiles) => {
    if (supabaseClient) {
      const uploadedFiles = await Promise.all(
        attachmentFiles.map(async (file) => {
          if (file.type.startsWith('image/')) {
            const { blob } = await compressImage(file, 1200, 0.82);
            const jpgName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
            const url = await uploadFileToSupabaseStorage('quotes', blob, jpgName, 'image/jpeg');
            return { name: file.name, url, isImage: true };
          }
          const url = await uploadFileToSupabaseStorage('quotes', file, file.name, file.type);
          return { name: file.name, url, isImage: false };
        })
      );

      const { error } = await supabaseClient.from('quote_requests').insert([
        {
          full_name: quoteInput.fullName,
          email: quoteInput.email,
          phone: quoteInput.phone,
          project_type: quoteInput.projectType,
          wood_species: quoteInput.woodSpecies,
          budget: quoteInput.budget,
          notes: quoteInput.notes,
          inspiration_urls: uploadedFiles
        }
      ]);

      if (error) throw error;
      return uploadedFiles;
    }

    const existingQuotes = loadLocalQuotes();
    existingQuotes.push({
      id: `quote-${Date.now()}`,
      createdAt: new Date().toLocaleString(),
      ...quoteInput,
      fileNames: attachmentFiles.map((f) => f.name),
      inspirationUrls: []
    });
    saveLocalQuotes(existingQuotes);
    return [];
  };

  const fetchQuoteRecords = async () => {
    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('quote_requests')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data || []).map((row) => ({
        id: row.id,
        createdAt: row.created_at ? new Date(row.created_at).toLocaleString() : '',
        fullName: row.full_name,
        email: row.email,
        phone: row.phone,
        projectType: row.project_type,
        woodSpecies: row.wood_species || 'Not specified',
        budget: row.budget || 'Not specified',
        notes: row.notes || '',
        inspirationUrls: Array.isArray(row.inspiration_urls) ? row.inspiration_urls : [],
        fileNames: Array.isArray(row.inspiration_urls)
          ? row.inspiration_urls.map((item) => item.name)
          : []
      }));
    }
    return loadLocalQuotes();
  };

  const deleteQuoteRecord = async (quote) => {
    if (supabaseClient) {
      const { error } = await supabaseClient.from('quote_requests').delete().eq('id', quote.id);
      if (error) throw error;
      return;
    }
    const remaining = loadLocalQuotes().filter((item) => item.id !== quote.id);
    saveLocalQuotes(remaining);
  };

  // =========================================================================
  // 5. Portfolio Gallery Interactive Filter & Hydrated Works (index.html)
  // =========================================================================
  const filterBtns = document.querySelectorAll('.filter-btn[data-filter]');
  const portfolioGrid = document.getElementById('portfolioGrid');
  let activePortfolioFilter = 'all';

  const applyPortfolioFilter = () => {
    if (!portfolioGrid) return;
    const cards = portfolioGrid.querySelectorAll('.portfolio-card');
    cards.forEach((card) => {
      const category = card.getAttribute('data-category');
      if (activePortfolioFilter === 'all' || category === activePortfolioFilter) {
        card.removeAttribute('hidden');
      } else {
        card.setAttribute('hidden', '');
      }
    });
  };

  const updatePortfolioCounts = () => {
    if (!portfolioGrid) return;
    const cards = Array.from(portfolioGrid.querySelectorAll('.portfolio-card'));
    filterBtns.forEach((btn) => {
      const filter = btn.getAttribute('data-filter');
      const countEl = btn.querySelector('.filter-count');
      if (!countEl) return;
      const count =
        filter === 'all'
          ? cards.length
          : cards.filter((c) => c.getAttribute('data-category') === filter).length;
      countEl.textContent = String(count);
    });
  };

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activePortfolioFilter = btn.getAttribute('data-filter') || 'all';
      filterBtns.forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      applyPortfolioFilter();
    });
  });

  // 6. Portfolio Project Detail Modal
  const modal = document.getElementById('projectModal');
  const modalClose = document.getElementById('modalClose');
  const modalImage = document.getElementById('modalImage');
  const modalCategory = document.getElementById('modalCategory');
  const modalTitle = document.getElementById('modalTitle');
  const modalDescription = document.getElementById('modalDescription');
  const modalWood = document.getElementById('modalWood');
  const modalTimeline = document.getElementById('modalTimeline');
  const modalDimensions = document.getElementById('modalDimensions');
  const modalFinish = document.getElementById('modalFinish');
  const modalQuoteBtn = document.getElementById('modalQuoteBtn');
  const projectNotes = document.getElementById('projectNotes');

  let activeProjectCategoryLabel = '';
  let activeProjectTitle = '';

  const openModal = (card) => {
    if (!modal) return;
    const img = card.querySelector('img');
    activeProjectTitle = card.getAttribute('data-title') || '';
    activeProjectCategoryLabel = card.getAttribute('data-category-label') || '';

    modalImage.src = img ? img.src : '';
    modalImage.alt = img ? img.alt : activeProjectTitle;
    modalCategory.textContent = activeProjectCategoryLabel;
    modalTitle.textContent = activeProjectTitle;
    modalDescription.textContent = card.getAttribute('data-description') || '';
    modalWood.textContent = card.getAttribute('data-wood') || '';
    modalTimeline.textContent = card.getAttribute('data-timeline') || '';
    modalDimensions.textContent = card.getAttribute('data-dimensions') || '';
    modalFinish.textContent = card.getAttribute('data-finish') || '';

    modal.removeAttribute('hidden');
    document.body.style.overflow = 'hidden';
  };

  const closeModal = () => {
    if (!modal) return;
    modal.setAttribute('hidden', '');
    document.body.style.overflow = '';
  };

  if (modalClose) modalClose.addEventListener('click', closeModal);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && !modal.hasAttribute('hidden')) {
      closeModal();
    }
  });

  if (modalQuoteBtn) {
    modalQuoteBtn.addEventListener('click', () => {
      closeModal();
      if (projectTypeSelect) {
        if (activeProjectCategoryLabel === 'Cabinetry') {
          projectTypeSelect.value = 'Kitchen Cabinetry & Wardrobes';
        } else if (activeProjectCategoryLabel === 'Custom Built-ins') {
          projectTypeSelect.value = 'All Types of House Woodwork';
        } else if (activeProjectCategoryLabel === 'Doors & Beds') {
          projectTypeSelect.value = 'Main Doors & Window Frames';
        } else {
          projectTypeSelect.value = 'Tables, Chairs & Beds';
        }
      }
      if (projectNotes && activeProjectTitle) {
        projectNotes.value = `Interested in a piece similar to "${activeProjectTitle}".`;
      }
    });
  }

  if (portfolioGrid) {
    portfolioGrid.querySelectorAll('.portfolio-card').forEach((card) => {
      const inspectBtn = card.querySelector('.portfolio-inspect-btn');
      if (inspectBtn) {
        inspectBtn.addEventListener('click', () => openModal(card));
      }
    });

    const createPortfolioCardFromUpload = (work) => {
      const meta = CATEGORY_MAP[work.category] || CATEGORY_MAP['house-woodwork'];
      const card = document.createElement('article');
      card.className = 'portfolio-card';
      card.setAttribute('data-uploaded-id', work.id);
      card.setAttribute('data-category', meta.portfolioCategory);
      card.setAttribute('data-title', work.title);
      card.setAttribute('data-category-label', meta.portfolioLabel);
      card.setAttribute('data-wood', work.wood);
      card.setAttribute('data-timeline', work.timeline || '3–4 Weeks');
      card.setAttribute('data-dimensions', work.dimensions || 'Custom Fit');
      card.setAttribute('data-finish', work.finish || 'Natural Wood Polish');
      card.setAttribute(
        'data-description',
        work.description || 'Custom woodwork crafted by Shri Anjaneya Woodworks.'
      );

      const mediaDiv = document.createElement('div');
      mediaDiv.className = 'portfolio-media';
      const img = document.createElement('img');
      img.src = work.images[0];
      img.alt = work.title;
      img.loading = 'lazy';
      const tag = document.createElement('span');
      tag.className = 'portfolio-category-tag';
      tag.textContent = meta.portfolioLabel;
      mediaDiv.appendChild(img);
      mediaDiv.appendChild(tag);

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'portfolio-body';
      const h3 = document.createElement('h3');
      h3.className = 'portfolio-title';
      h3.textContent = work.title;

      const specs = document.createElement('div');
      specs.className = 'portfolio-specs';
      const woodPill = document.createElement('span');
      woodPill.className = 'spec-pill';
      woodPill.innerHTML = '<strong>Wood:</strong> ';
      woodPill.appendChild(document.createTextNode(work.wood));
      const timePill = document.createElement('span');
      timePill.className = 'spec-pill';
      timePill.innerHTML = '<strong>Timeline:</strong> ';
      timePill.appendChild(document.createTextNode(work.timeline || '3–4 Weeks'));
      specs.appendChild(woodPill);
      specs.appendChild(timePill);

      const inspectBtn = document.createElement('button');
      inspectBtn.type = 'button';
      inspectBtn.className = 'portfolio-inspect-btn';
      inspectBtn.innerHTML = 'View Project Details &rarr;';
      inspectBtn.addEventListener('click', () => openModal(card));

      bodyDiv.appendChild(h3);
      bodyDiv.appendChild(specs);
      bodyDiv.appendChild(inspectBtn);

      card.appendChild(mediaDiv);
      card.appendChild(bodyDiv);
      return card;
    };

    try {
      const existingUploaded = await fetchUploadedWorks();
      existingUploaded.forEach((work) => {
        if (work.images && work.images.length > 0) {
          portfolioGrid.prepend(createPortfolioCardFromUpload(work));
        }
      });
      updatePortfolioCounts();
      applyPortfolioFilter();
    } catch {
      // Fail quietly so built-in cards stay intact
    }
  }

  // =========================================================================
  // 7. File Upload Preview & Management (Quote Request Form)
  // =========================================================================
  const fileInput = document.getElementById('inspirationFiles');
  const dropzone = document.getElementById('uploadDropzone');
  const fileListEl = document.getElementById('uploadedFileList');
  const MAX_FILES = 5;
  let selectedFiles = [];

  const renderFileList = () => {
    if (!fileListEl) return;
    fileListEl.innerHTML = '';

    selectedFiles.forEach((file, index) => {
      const li = document.createElement('li');
      li.className = 'uploaded-file-item';

      const meta = document.createElement('div');
      meta.className = 'uploaded-file-meta';

      if (file.type.startsWith('image/')) {
        const thumb = document.createElement('img');
        thumb.className = 'uploaded-thumb';
        thumb.alt = file.name;
        thumb.src = URL.createObjectURL(file);
        thumb.onload = () => URL.revokeObjectURL(thumb.src);
        meta.appendChild(thumb);
      }

      const nameSpan = document.createElement('span');
      nameSpan.className = 'uploaded-file-name';
      nameSpan.textContent = `${file.name} (${formatBytes(file.size)})`;
      meta.appendChild(nameSpan);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'remove-file-btn';
      removeBtn.setAttribute('aria-label', `Remove ${file.name}`);
      removeBtn.innerHTML = '&times;';
      removeBtn.addEventListener('click', () => {
        selectedFiles.splice(index, 1);
        renderFileList();
      });

      li.appendChild(meta);
      li.appendChild(removeBtn);
      fileListEl.appendChild(li);
    });
  };

  const addFiles = (incoming) => {
    const incomingArr = Array.from(incoming || []);
    for (const file of incomingArr) {
      if (selectedFiles.length >= MAX_FILES) break;
      const duplicate = selectedFiles.some(
        (existing) => existing.name === file.name && existing.size === file.size
      );
      if (!duplicate) {
        selectedFiles.push(file);
      }
    }
    renderFileList();
  };

  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      addFiles(e.target.files);
      fileInput.value = '';
    });
  }

  if (dropzone) {
    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files) {
        addFiles(e.dataTransfer.files);
      }
    });
  }

  // 8. Quote Form Validation & Delivery (Supabase + WhatsApp + Optional Webhook)
  const quoteForm = document.getElementById('quoteForm');
  const formSuccess = document.getElementById('formSuccess');
  const successSummary = document.getElementById('successSummary');
  const resetQuoteBtn = document.getElementById('resetQuoteBtn');

  const setFieldError = (inputId, errorId, message) => {
    const input = document.getElementById(inputId);
    const errorEl = document.getElementById(errorId);
    if (input) input.classList.toggle('invalid', Boolean(message));
    if (errorEl) errorEl.textContent = message || '';
  };

  if (quoteForm) {
    quoteForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const fullName = document.getElementById('fullName').value.trim();
      const email = document.getElementById('email').value.trim();
      const phone = document.getElementById('phone').value.trim();
      const projectType = projectTypeSelect ? projectTypeSelect.value : '';
      const woodSpecies = document.getElementById('woodSpecies').value;
      const budget = document.getElementById('budget') ? document.getElementById('budget').value : '';
      const notes = projectNotes ? projectNotes.value.trim() : '';

      let valid = true;

      if (fullName.length < 2) {
        setFieldError('fullName', 'fullNameError', 'Please enter your name.');
        valid = false;
      } else {
        setFieldError('fullName', 'fullNameError', '');
      }

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(email)) {
        setFieldError('email', 'emailError', 'Please enter a valid email address.');
        valid = false;
      } else {
        setFieldError('email', 'emailError', '');
      }

      const digitsCount = phone.replace(/\D/g, '').length;
      if (digitsCount < 10) {
        setFieldError('phone', 'phoneError', 'Please enter a valid 10-digit mobile number.');
        valid = false;
      } else {
        setFieldError('phone', 'phoneError', '');
      }

      if (!projectType) {
        setFieldError('projectType', 'projectTypeError', 'Please choose a project type.');
        valid = false;
      } else {
        setFieldError('projectType', 'projectTypeError', '');
      }

      if (!valid) return;

      const submitBtn = quoteForm.querySelector('button[type="submit"]');
      const originalBtnText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting Request...';
      }

      try {
        await submitQuoteRecord(
          {
            fullName,
            email,
            phone,
            projectType,
            woodSpecies: woodSpecies || 'Not specified',
            budget: budget || 'Not specified',
            notes
          },
          selectedFiles
        );
      } catch {
        // Fallback so customer still receives WhatsApp send option
      }

      if (CONFIG.QUOTE_WEBHOOK_URL) {
        const formData = new FormData(quoteForm);
        selectedFiles.forEach((f) => formData.append('attachments', f));
        fetch(CONFIG.QUOTE_WEBHOOK_URL, { method: 'POST', body: formData }).catch(() => {});
      }

      const whatsappLines = [
        '*New Quote Request — Shri Anjaneya Woodworks*',
        `Name: ${fullName}`,
        `Mobile: ${phone}`,
        `Email: ${email}`,
        `Project Type: ${projectType}`,
        woodSpecies ? `Preferred Wood: ${woodSpecies}` : '',
        budget ? `Estimated Budget: ${budget}` : '',
        notes ? `Details: ${notes}` : '',
        selectedFiles.length > 0
          ? `Files Selected: ${selectedFiles.map((f) => f.name).join(', ')}`
          : ''
      ].filter(Boolean);

      const whatsappUrl = `https://wa.me/${SHOP_WHATSAPP}?text=${encodeURIComponent(
        whatsappLines.join('\n')
      )}`;

      const sendWhatsappQuoteBtn = document.getElementById('sendWhatsappQuoteBtn');
      if (sendWhatsappQuoteBtn) {
        sendWhatsappQuoteBtn.href = whatsappUrl;
      }

      const woodNote = woodSpecies ? ` in ${woodSpecies}` : '';
      const filesNote =
        selectedFiles.length > 0 && !supabaseClient
          ? ` Please also attach your ${selectedFiles.length} inspiration photo${selectedFiles.length > 1 ? 's' : ''} inside WhatsApp.`
          : '';

      if (successSummary) {
        successSummary.textContent = `Thank you, ${fullName}! Your ${projectType} inquiry${woodNote} has been saved. You can also tap below to send it directly to our WhatsApp (9949279918) for a faster reply.${filesNote}`;
      }

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalBtnText;
      }

      quoteForm.setAttribute('hidden', '');
      if (formSuccess) formSuccess.removeAttribute('hidden');
    });
  }

  if (resetQuoteBtn) {
    resetQuoteBtn.addEventListener('click', () => {
      quoteForm.reset();
      selectedFiles = [];
      renderFileList();
      if (formSuccess) formSuccess.setAttribute('hidden', '');
      quoteForm.removeAttribute('hidden');
    });
  }

  // =========================================================================
  // 9. Dedicated Works Gallery Page (works.html)
  // =========================================================================
  const worksFilterBtns = document.querySelectorAll('[data-works-filter]');
  const worksSections = document.querySelectorAll('[data-works-group]');
  const worksLightbox = document.getElementById('worksLightbox');
  const lightboxClose = document.getElementById('lightboxClose');
  const lightboxImage = document.getElementById('lightboxImage');
  const lightboxCategory = document.getElementById('lightboxCategory');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const lightboxDesc = document.getElementById('lightboxDesc');
  const lightboxWood = document.getElementById('lightboxWood');
  const lightboxTimeline = document.getElementById('lightboxTimeline');
  const lightboxDimensions = document.getElementById('lightboxDimensions');
  const lightboxQuoteLink = document.getElementById('lightboxQuoteLink');
  const lightboxPrev = document.getElementById('lightboxPrev');
  const lightboxNext = document.getElementById('lightboxNext');
  const lightboxThumbs = document.getElementById('lightboxThumbs');

  let currentWorkIndex = 0;

  const updateWorksFilterCounts = () => {
    if (worksFilterBtns.length === 0) return;
    const allCards = document.querySelectorAll('.work-photo-card');
    worksFilterBtns.forEach((btn) => {
      const group = btn.getAttribute('data-works-filter');
      const countEl = btn.querySelector('.filter-count');
      if (!countEl) return;
      if (group === 'all') {
        countEl.textContent = String(allCards.length);
      } else {
        const sec = document.querySelector(`[data-works-group="${group}"]`);
        const count = sec ? sec.querySelectorAll('.work-photo-card').length : 0;
        countEl.textContent = String(count);
      }
    });
  };

  if (worksFilterBtns.length > 0 && worksSections.length > 0) {
    worksFilterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosenGroup = btn.getAttribute('data-works-filter');

        worksFilterBtns.forEach((b) => {
          const isActive = b === btn;
          b.classList.toggle('active', isActive);
          b.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });

        worksSections.forEach((sec) => {
          const groupName = sec.getAttribute('data-works-group');
          if (chosenGroup === 'all' || groupName === chosenGroup) {
            sec.removeAttribute('hidden');
          } else {
            sec.setAttribute('hidden', '');
          }
        });
      });
    });
  }

  const getVisibleWorkCards = () =>
    Array.from(document.querySelectorAll('.work-photo-card')).filter((card) => {
      const parentSection = card.closest('[data-works-group]');
      return !parentSection || !parentSection.hasAttribute('hidden');
    });

  const showLightboxCard = (card) => {
    if (!worksLightbox || !card) return;
    const img = card.querySelector('img');
    const title = card.getAttribute('data-work-title') || '';
    const workType = card.getAttribute('data-work-type') || '';
    let galleryImages = [];
    try {
      const rawGallery = card.getAttribute('data-work-images');
      if (rawGallery) galleryImages = JSON.parse(rawGallery);
    } catch {
      galleryImages = [];
    }

    const primarySrc = galleryImages[0] || (img ? img.src : '');
    lightboxImage.src = primarySrc;
    lightboxImage.alt = img ? img.alt : title;
    lightboxCategory.textContent = card.getAttribute('data-work-category') || '';
    lightboxTitle.textContent = title;
    lightboxDesc.textContent = card.getAttribute('data-work-desc') || '';
    lightboxWood.textContent = card.getAttribute('data-work-wood') || '';
    lightboxTimeline.textContent = card.getAttribute('data-work-timeline') || '';
    lightboxDimensions.textContent = card.getAttribute('data-work-dimensions') || '';

    if (lightboxThumbs) {
      lightboxThumbs.innerHTML = '';
      if (galleryImages.length > 1) {
        lightboxThumbs.removeAttribute('hidden');
        galleryImages.forEach((src, idx) => {
          const thumbBtn = document.createElement('button');
          thumbBtn.type = 'button';
          thumbBtn.className = `lightbox-thumb-btn${idx === 0 ? ' active' : ''}`;
          thumbBtn.setAttribute('aria-label', `View photo ${idx + 1}`);
          const thumbImg = document.createElement('img');
          thumbImg.src = src;
          thumbImg.alt = `${title} photo ${idx + 1}`;
          thumbBtn.appendChild(thumbImg);
          thumbBtn.addEventListener('click', () => {
            lightboxImage.src = src;
            lightboxThumbs.querySelectorAll('.lightbox-thumb-btn').forEach((b) => {
              b.classList.toggle('active', b === thumbBtn);
            });
          });
          lightboxThumbs.appendChild(thumbBtn);
        });
      } else {
        lightboxThumbs.setAttribute('hidden', '');
      }
    }

    if (lightboxQuoteLink && workType) {
      lightboxQuoteLink.href = `index.html?type=${encodeURIComponent(workType)}#quote`;
    }

    worksLightbox.removeAttribute('hidden');
    document.body.style.overflow = 'hidden';
  };

  const closeLightbox = () => {
    if (!worksLightbox) return;
    worksLightbox.setAttribute('hidden', '');
    document.body.style.overflow = '';
  };

  const attachWorkCardTrigger = (card) => {
    const trigger = card.querySelector('.work-photo-trigger');
    if (!trigger) return;
    trigger.addEventListener('click', () => {
      const visible = getVisibleWorkCards();
      currentWorkIndex = Math.max(0, visible.indexOf(card));
      showLightboxCard(visible[currentWorkIndex]);
    });
  };

  const createWorksGalleryCard = (work) => {
    const meta = CATEGORY_MAP[work.category] || CATEGORY_MAP['house-woodwork'];
    const card = document.createElement('article');
    card.className = 'work-photo-card';
    card.setAttribute('data-uploaded-id', work.id);
    card.setAttribute('data-work-title', work.title);
    card.setAttribute('data-work-category', meta.worksLabel);
    card.setAttribute('data-work-type', meta.quoteType);
    card.setAttribute('data-work-wood', work.wood);
    card.setAttribute('data-work-timeline', work.timeline || '3–4 Weeks');
    card.setAttribute('data-work-dimensions', work.dimensions || 'Custom Fit');
    card.setAttribute(
      'data-work-desc',
      work.description || 'Custom woodwork crafted by Shri Anjaneya Woodworks.'
    );
    card.setAttribute('data-work-images', JSON.stringify(work.images));

    const triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.className = 'work-photo-trigger';
    triggerBtn.setAttribute('aria-label', `View ${work.title}`);

    const img = document.createElement('img');
    img.src = work.images[0];
    img.alt = work.title;
    img.loading = 'lazy';
    triggerBtn.appendChild(img);

    if (work.images.length > 1) {
      const countBadge = document.createElement('span');
      countBadge.className = 'photo-count-badge';
      countBadge.textContent = `${work.images.length} Photos`;
      triggerBtn.appendChild(countBadge);
    }

    const zoomBadge = document.createElement('span');
    zoomBadge.className = 'zoom-badge';
    zoomBadge.textContent = 'View Larger';
    triggerBtn.appendChild(zoomBadge);

    const infoDiv = document.createElement('div');
    infoDiv.className = 'work-photo-info';

    const h3 = document.createElement('h3');
    h3.textContent = work.title;

    const metaLine = document.createElement('p');
    metaLine.className = 'work-meta-line';
    const finishText = work.finish ? ` • ${work.finish}` : '';
    const timelineText = work.timeline ? ` • ${work.timeline}` : '';
    metaLine.textContent = `${work.wood}${finishText}${timelineText}`;

    infoDiv.appendChild(h3);
    infoDiv.appendChild(metaLine);

    card.appendChild(triggerBtn);
    card.appendChild(infoDiv);
    attachWorkCardTrigger(card);
    return card;
  };

  if (worksLightbox) {
    document.querySelectorAll('.work-photo-card').forEach(attachWorkCardTrigger);

    try {
      const storedWorks = await fetchUploadedWorks();
      storedWorks.forEach((work) => {
        if (!work.images || work.images.length === 0) return;
        const meta = CATEGORY_MAP[work.category] || CATEGORY_MAP['house-woodwork'];
        const targetGrid = document.querySelector(
          `[data-works-group="${meta.worksGroup}"] .works-grid`
        );
        if (targetGrid) {
          targetGrid.prepend(createWorksGalleryCard(work));
        }
      });
      updateWorksFilterCounts();
    } catch {
      // Fail quietly so built-in cards stay intact
    }

    if (lightboxPrev) {
      lightboxPrev.addEventListener('click', () => {
        const visible = getVisibleWorkCards();
        if (visible.length === 0) return;
        currentWorkIndex = (currentWorkIndex - 1 + visible.length) % visible.length;
        showLightboxCard(visible[currentWorkIndex]);
      });
    }

    if (lightboxNext) {
      lightboxNext.addEventListener('click', () => {
        const visible = getVisibleWorkCards();
        if (visible.length === 0) return;
        currentWorkIndex = (currentWorkIndex + 1) % visible.length;
        showLightboxCard(visible[currentWorkIndex]);
      });
    }

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);

    worksLightbox.addEventListener('click', (e) => {
      if (e.target === worksLightbox) closeLightbox();
    });

    document.addEventListener('keydown', (e) => {
      if (worksLightbox.hasAttribute('hidden')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft' && lightboxPrev) lightboxPrev.click();
      if (e.key === 'ArrowRight' && lightboxNext) lightboxNext.click();
    });
  }

  // =========================================================================
  // 10. Private Workshop Upload & Quote Inbox Portal (workshop-upload.html)
  // =========================================================================
  const uploadWorkForm = document.getElementById('uploadWorkForm');
  const workImagesInput = document.getElementById('workImagesInput');
  const workImagesDropzone = document.getElementById('workImagesDropzone');
  const workPreviewList = document.getElementById('workPreviewList');
  const uploadWorkStatus = document.getElementById('uploadWorkStatus');
  const uploadedWorksManager = document.getElementById('uploadedWorksManager');
  const quoteInboxList = document.getElementById('quoteInboxList');
  const portalModeBadge = document.getElementById('portalModeBadge');
  const portalModeDetails = document.getElementById('portalModeDetails');
  const ownerAuthSection = document.getElementById('ownerAuthSection');
  const portalWorkspace = document.getElementById('portalWorkspace');
  const ownerLoginForm = document.getElementById('ownerLoginForm');
  const ownerAuthError = document.getElementById('ownerAuthError');
  const ownerSignOutBtn = document.getElementById('ownerSignOutBtn');
  const refreshInboxBtn = document.getElementById('refreshInboxBtn');
  let pendingWorkFiles = [];

  const renderUploadedWorksManager = async () => {
    if (!uploadedWorksManager) return;
    uploadedWorksManager.innerHTML = '';

    let works = [];
    try {
      works = await fetchUploadedWorks();
    } catch {
      works = [];
    }

    if (works.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'manager-empty-note';
      empty.textContent = 'No custom works uploaded yet. Use the form to publish your first piece.';
      uploadedWorksManager.appendChild(empty);
      return;
    }

    works
      .slice()
      .reverse()
      .forEach((work) => {
        const meta = CATEGORY_MAP[work.category] || CATEGORY_MAP['house-woodwork'];
        const row = document.createElement('div');
        row.className = 'manager-work-item';

        const left = document.createElement('div');
        left.className = 'manager-work-left';

        const thumb = document.createElement('img');
        thumb.className = 'manager-work-thumb';
        thumb.src = (work.images && work.images[0]) || '';
        thumb.alt = work.title;

        const textWrap = document.createElement('div');
        textWrap.style.minWidth = '0';
        const titleEl = document.createElement('div');
        titleEl.className = 'manager-work-title';
        titleEl.textContent = work.title;

        const metaEl = document.createElement('div');
        metaEl.className = 'manager-work-meta';
        const photoCount = work.images ? work.images.length : 0;
        metaEl.textContent = `${meta.worksLabel} • ${work.wood} • ${photoCount} photo${photoCount === 1 ? '' : 's'}`;

        textWrap.appendChild(titleEl);
        textWrap.appendChild(metaEl);
        left.appendChild(thumb);
        left.appendChild(textWrap);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'remove-work-btn';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', async () => {
          removeBtn.disabled = true;
          removeBtn.textContent = 'Removing...';
          try {
            await deleteUploadedWork(work);
            await renderUploadedWorksManager();
          } catch {
            removeBtn.disabled = false;
            removeBtn.textContent = 'Remove';
          }
        });

        row.appendChild(left);
        row.appendChild(removeBtn);
        uploadedWorksManager.appendChild(row);
      });
  };

  const renderQuoteInbox = async () => {
    if (!quoteInboxList) return;
    quoteInboxList.innerHTML = '';

    let quotes = [];
    try {
      quotes = await fetchQuoteRecords();
    } catch {
      const errNote = document.createElement('p');
      errNote.className = 'manager-empty-note';
      errNote.textContent = 'Could not load quote requests right now. Please check your connection or sign in again.';
      quoteInboxList.appendChild(errNote);
      return;
    }

    if (quotes.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'manager-empty-note';
      empty.textContent = supabaseClient
        ? 'No customer quote requests yet.'
        : 'No quote requests saved in this browser yet.';
      quoteInboxList.appendChild(empty);
      return;
    }

    quotes
      .slice()
      .reverse()
      .forEach((q) => {
        const card = document.createElement('article');
        card.className = 'quote-inbox-card';

        const header = document.createElement('div');
        header.className = 'quote-inbox-header';

        const titleWrap = document.createElement('div');
        const h3 = document.createElement('h3');
        h3.textContent = q.fullName;
        const dateSpan = document.createElement('span');
        dateSpan.className = 'quote-inbox-date';
        dateSpan.textContent = q.createdAt || '';
        titleWrap.appendChild(h3);
        titleWrap.appendChild(dateSpan);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'remove-work-btn';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', async () => {
          removeBtn.disabled = true;
          try {
            await deleteQuoteRecord(q);
            await renderQuoteInbox();
          } catch {
            removeBtn.disabled = false;
          }
        });

        header.appendChild(titleWrap);
        header.appendChild(removeBtn);

        const contactMeta = document.createElement('p');
        contactMeta.className = 'quote-inbox-meta';
        contactMeta.innerHTML = '<strong>Phone:</strong> ';
        contactMeta.appendChild(document.createTextNode(`${q.phone} • `));
        const emailStrong = document.createElement('strong');
        emailStrong.textContent = 'Email: ';
        contactMeta.appendChild(emailStrong);
        contactMeta.appendChild(document.createTextNode(q.email));

        const specMeta = document.createElement('p');
        specMeta.className = 'quote-inbox-meta';
        specMeta.innerHTML = '<strong>Work:</strong> ';
        specMeta.appendChild(
          document.createTextNode(`${q.projectType} • ${q.woodSpecies} • ${q.budget}`)
        );

        card.appendChild(header);
        card.appendChild(contactMeta);
        card.appendChild(specMeta);

        if (q.notes) {
          const notesEl = document.createElement('p');
          notesEl.className = 'quote-inbox-notes';
          notesEl.textContent = q.notes;
          card.appendChild(notesEl);
        }

        if (q.inspirationUrls && q.inspirationUrls.length > 0) {
          const thumbsWrap = document.createElement('div');
          thumbsWrap.className = 'quote-inspiration-thumbs';
          q.inspirationUrls.forEach((item) => {
            const a = document.createElement('a');
            a.className = 'quote-inspiration-link';
            a.href = item.url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            if (item.isImage) {
              const img = document.createElement('img');
              img.src = item.url;
              img.alt = item.name;
              a.appendChild(img);
            }
            a.appendChild(document.createTextNode(item.name));
            thumbsWrap.appendChild(a);
          });
          card.appendChild(thumbsWrap);
        } else if (q.fileNames && q.fileNames.length > 0) {
          const filesEl = document.createElement('p');
          filesEl.className = 'quote-inbox-meta';
          filesEl.innerHTML = '<strong>Files:</strong> ';
          filesEl.appendChild(document.createTextNode(q.fileNames.join(', ')));
          card.appendChild(filesEl);
        }

        const actions = document.createElement('div');
        actions.className = 'quote-inbox-actions';
        const cleanDigits = (q.phone || '').replace(/\D/g, '');
        const waDigits = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
        const replyLink = document.createElement('a');
        replyLink.className = 'btn btn-primary btn-sm';
        replyLink.href = `https://wa.me/${waDigits}?text=${encodeURIComponent(
          `Namaste ${q.fullName}, thank you for contacting Shri Anjaneya Woodworks regarding your ${q.projectType} inquiry.`
        )}`;
        replyLink.target = '_blank';
        replyLink.rel = 'noopener noreferrer';
        replyLink.textContent = 'Reply on WhatsApp';

        const callLink = document.createElement('a');
        callLink.className = 'service-link';
        callLink.href = `tel:${cleanDigits}`;
        callLink.textContent = `Call ${q.phone}`;

        actions.appendChild(replyLink);
        actions.appendChild(callLink);
        card.appendChild(actions);

        quoteInboxList.appendChild(card);
      });
  };

  const initOwnerPortal = async () => {
    if (!portalWorkspace) return;

    if (supabaseClient) {
      if (portalModeBadge) {
        portalModeBadge.textContent = 'Cloud Synced (Supabase)';
        portalModeBadge.classList.add('cloud');
      }
      if (portalModeDetails) {
        portalModeDetails.innerHTML =
          '<li>Connected to Supabase Cloud Database &amp; Storage.</li>' +
          '<li>Uploaded works appear live for all GitHub Pages visitors.</li>' +
          '<li>Customer quote requests &amp; inspiration photos sync straight here.</li>';
      }

      const { data } = await supabaseClient.auth.getSession();
      const hasSession = Boolean(data && data.session);

      if (hasSession) {
        if (ownerAuthSection) ownerAuthSection.setAttribute('hidden', '');
        portalWorkspace.removeAttribute('hidden');
        if (ownerSignOutBtn) ownerSignOutBtn.removeAttribute('hidden');
        await Promise.all([renderUploadedWorksManager(), renderQuoteInbox()]);
      } else {
        if (ownerAuthSection) ownerAuthSection.removeAttribute('hidden');
        portalWorkspace.setAttribute('hidden', '');
        if (ownerSignOutBtn) ownerSignOutBtn.setAttribute('hidden', '');
      }
    } else {
      if (portalModeBadge) {
        portalModeBadge.textContent = 'Local Browser Mode';
        portalModeBadge.classList.remove('cloud');
      }
      if (ownerAuthSection) ownerAuthSection.setAttribute('hidden', '');
      portalWorkspace.removeAttribute('hidden');
      if (ownerSignOutBtn) ownerSignOutBtn.setAttribute('hidden', '');
      await Promise.all([renderUploadedWorksManager(), renderQuoteInbox()]);
    }
  };

  if (ownerLoginForm && supabaseClient) {
    ownerLoginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ownerAuthError) ownerAuthError.textContent = '';

      const email = document.getElementById('ownerEmail').value.trim();
      const password = document.getElementById('ownerPassword').value;
      const loginBtn = document.getElementById('ownerLoginSubmitBtn');

      if (!email || !password) {
        if (ownerAuthError) ownerAuthError.textContent = 'Please enter both email and password.';
        return;
      }

      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = 'Signing in...';
      }

      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

      if (loginBtn) {
        loginBtn.disabled = false;
        loginBtn.textContent = 'Sign In to Portal';
      }

      if (error) {
        if (ownerAuthError) ownerAuthError.textContent = error.message || 'Sign in failed.';
        return;
      }

      await initOwnerPortal();
    });
  }

  if (ownerSignOutBtn && supabaseClient) {
    ownerSignOutBtn.addEventListener('click', async () => {
      await supabaseClient.auth.signOut();
      await initOwnerPortal();
    });
  }

  if (refreshInboxBtn) {
    refreshInboxBtn.addEventListener('click', async () => {
      refreshInboxBtn.disabled = true;
      await renderQuoteInbox();
      refreshInboxBtn.disabled = false;
    });
  }

  await initOwnerPortal();

  // Upload Work Form Image Previews & Submit
  const renderWorkImagePreviews = () => {
    if (!workPreviewList) return;
    workPreviewList.innerHTML = '';

    pendingWorkFiles.forEach((file, index) => {
      const li = document.createElement('li');
      li.className = 'uploaded-file-item';

      const meta = document.createElement('div');
      meta.className = 'uploaded-file-meta';

      const thumb = document.createElement('img');
      thumb.className = 'uploaded-thumb';
      thumb.alt = file.name;
      thumb.src = URL.createObjectURL(file);
      thumb.onload = () => URL.revokeObjectURL(thumb.src);
      meta.appendChild(thumb);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'uploaded-file-name';
      nameSpan.textContent = `${file.name} (${formatBytes(file.size)})`;
      meta.appendChild(nameSpan);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'remove-file-btn';
      removeBtn.setAttribute('aria-label', `Remove ${file.name}`);
      removeBtn.innerHTML = '&times;';
      removeBtn.addEventListener('click', () => {
        pendingWorkFiles.splice(index, 1);
        renderWorkImagePreviews();
      });

      li.appendChild(meta);
      li.appendChild(removeBtn);
      workPreviewList.appendChild(li);
    });
  };

  const addWorkFiles = (incoming) => {
    const incomingArr = Array.from(incoming || []);
    for (const file of incomingArr) {
      if (!file.type.startsWith('image/')) continue;
      if (pendingWorkFiles.length >= 4) break;
      const duplicate = pendingWorkFiles.some(
        (existing) => existing.name === file.name && existing.size === file.size
      );
      if (!duplicate) {
        pendingWorkFiles.push(file);
      }
    }
    renderWorkImagePreviews();
    setFieldError('workImagesInput', 'workImagesError', '');
  };

  if (workImagesInput) {
    workImagesInput.addEventListener('change', (e) => {
      addWorkFiles(e.target.files);
      workImagesInput.value = '';
    });
  }

  if (workImagesDropzone) {
    ['dragenter', 'dragover'].forEach((evt) => {
      workImagesDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        workImagesDropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      workImagesDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        workImagesDropzone.classList.remove('dragover');
      });
    });

    workImagesDropzone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files) {
        addWorkFiles(e.dataTransfer.files);
      }
    });
  }

  if (uploadWorkForm) {
    uploadWorkForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const title = document.getElementById('workTitle').value.trim();
      const category = document.getElementById('workCategory').value;
      const wood = document.getElementById('workWood').value.trim();
      const timeline = document.getElementById('workTimeline').value.trim();
      const dimensions = document.getElementById('workDimensions').value.trim();
      const finish = document.getElementById('workFinish').value.trim();
      const description = document.getElementById('workDescription').value.trim();

      let isValid = true;

      if (title.length < 2) {
        setFieldError('workTitle', 'workTitleError', 'Please enter a work title.');
        isValid = false;
      } else {
        setFieldError('workTitle', 'workTitleError', '');
      }

      if (!category) {
        setFieldError('workCategory', 'workCategoryError', 'Please select a category.');
        isValid = false;
      } else {
        setFieldError('workCategory', 'workCategoryError', '');
      }

      if (wood.length < 2) {
        setFieldError('workWood', 'workWoodError', 'Please enter the wood species used.');
        isValid = false;
      } else {
        setFieldError('workWood', 'workWoodError', '');
      }

      if (pendingWorkFiles.length === 0) {
        setFieldError('workImagesInput', 'workImagesError', 'Please upload at least 1 photo.');
        isValid = false;
      } else {
        setFieldError('workImagesInput', 'workImagesError', '');
      }

      if (!isValid) return;

      const publishBtn = document.getElementById('publishWorkBtn');
      if (publishBtn) {
        publishBtn.disabled = true;
        publishBtn.textContent = 'Publishing...';
      }

      try {
        const newWork = await createUploadedWork(
          {
            title,
            category,
            wood,
            timeline: timeline || '3–4 Weeks',
            dimensions: dimensions || 'Custom Fit',
            finish: finish || 'Natural Wood Polish',
            description:
              description || 'Custom woodwork crafted by Shri Anjaneya Woodworks.'
          },
          pendingWorkFiles
        );

        const meta = CATEGORY_MAP[newWork.category] || CATEGORY_MAP['house-woodwork'];
        await renderUploadedWorksManager();

        uploadWorkForm.reset();
        pendingWorkFiles = [];
        renderWorkImagePreviews();

        if (uploadWorkStatus) {
          uploadWorkStatus.textContent = `Published "${newWork.title}" to ${meta.worksLabel}! It is now live in the Works Gallery and Home Portfolio.`;
          uploadWorkStatus.removeAttribute('hidden');
        }
      } catch (err) {
        setFieldError(
          'workImagesInput',
          'workImagesError',
          err && err.message
            ? err.message
            : 'Could not save work. Please verify your Supabase connection or image sizes.'
        );
      } finally {
        if (publishBtn) {
          publishBtn.disabled = false;
          publishBtn.textContent = 'Publish Work to Gallery';
        }
      }
    });
  }
});
