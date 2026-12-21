(() => {
  const current = () => {
    const images = Array.from(document.querySelectorAll('img[alt^="Page "]'));
    return images.find(image => /^Page \d+$/.test(image.alt) && !image.closest('[role="dialog"][aria-label="All Pages"]') &&
      image.getBoundingClientRect().width > 0 && image.getBoundingClientRect().height > 0);
  };
  const pageNumber = image => Number(image.alt.slice(5));
  function totalPages() {
    const control = document.querySelector('[aria-label="All Pages"]');
    const match = control?.textContent.match(/\/\s*(\d+)/);
    if (match) return Number(match[1]);
    const text = document.body.textContent.match(/Page\s+\d+\s+of\s+(\d+)/i);
    return text ? Number(text[1]) : 0;
  }
  function attachReader(route,start,total) {

    const host = document.createElement('comic-spread-reader');
    const root = host.attachShadow({mode:'open'});
    const imageLayer = start.parentElement?.parentElement;
    if (!imageLayer) return;

    const css = String.raw`
      :host{all:initial;position:absolute;inset:0;display:grid;grid-template: minmax(0,1fr) / minmax(0,1fr);place-items:center;pointer-events:none;overflow:hidden}
      :host(:not([data-active])){display:none}
      .cover-background{position:absolute;inset:-10vmin;width:calc(100% + 20vmin);height:calc(100% + 20vmin);object-fit:cover;filter:blur(clamp(7px,2vmin,21px)) brightness(.62);pointer-events:none}
      .cover-background[hidden]{display:none}
      :host([data-background]) .book:has(> .page)::before,.turn-ambient{
        content:"";position:absolute;inset:0 -36px -32px;pointer-events:none;
        background:
          radial-gradient(ellipse at center,rgb(0 0 0 / 37%),transparent 71%) center bottom / 100% 88px,
          radial-gradient(ellipse at center,rgb(0 0 0 / 20%),transparent 71%) left 70% / 88px 92%,
          radial-gradient(ellipse at center,rgb(0 0 0 / 20%),transparent 71%) right 70% / 88px 92%;
        background-repeat:no-repeat
      }
      :host([data-background]) .book:has(> .page.center)::before{left:calc(25% - 36px);right:calc(25% - 36px)}
      :host([data-spine]) .book:has(> .page.left + .page.right)::after,.turn-spine{
        content:"";position:absolute;z-index:1;inset-block:var(--spine-inset,0%);left:50%;width:clamp(23.4px,6.5%,67.6px);
        transform:translateX(-50%);pointer-events:none;
        background:linear-gradient(to right,transparent,rgb(0 0 0 / 14%) 18%,rgb(0 0 0 / 62%) 36%,#000 49%,#000 51%,rgb(0 0 0 / 62%) 64%,rgb(0 0 0 / 14%) 82%,transparent);
        opacity:.84
      }
      .turn-spine{transform:translateX(-50%)}
      .turn-flat{position:absolute;inset:0;z-index:2;pointer-events:none}
      :host(:not([data-spine])) .turn-spine,:host(:not([data-spine])) .turn-crease{display:none}
      .turn-cast{position:absolute;inset:0;pointer-events:none;opacity:0;
        background:linear-gradient(90deg,transparent 8%,rgb(10 7 13 / 76%) 48%,rgb(10 7 13 / 64%) 58%,transparent 95%)
      }
      .book{position:relative;width:var(--book-width);height:var(--book-height);perspective:1800px;user-select:none}
      .page,.face{position:absolute;top:0;height:100%;overflow:hidden}
      .page{width:50%}
      .page img,.face img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none}
      .left{left:0}.right{left:50%}.center{left:25%}.wide{left:0;width:100%}
      .left img,.face.back img{object-position:right center}
      .right img,.face.front img{object-position:left center}
      .page.half img,.face.wide-texture img{position:absolute;top:0;object-position:center}
      .page.half img{width:200%;max-width:none}
      .page.half.right img{left:-100%}
      .stack,.leaf{position:absolute;inset:0;transform-style:preserve-3d}
      .leaf{left:50%}
      .strip{position:absolute;left:0;top:0;height:100%;transform-origin:left center;transform-style:preserve-3d}
      .face{inset:0;width:100%;backface-visibility:hidden}
      .face img{position:absolute;top:0;max-width:none}
      .turn-crease{position:absolute;inset-inline:0;pointer-events:none;background-repeat:no-repeat;
        background-image:linear-gradient(var(--crease-direction),#000,rgb(0 0 0 / 62%) calc(var(--crease-width)*.28),rgb(0 0 0 / 14%) calc(var(--crease-width)*.64),transparent var(--crease-width))
      }
      .front .turn-crease{--crease-direction:to right}
      .back .turn-crease{--crease-direction:to left}
      .back{transform:rotateY(180deg)}
      :host([data-zoom-switch]) .book{visibility:hidden}
      .zoom-preview{position:absolute;top:0;left:0;width:100%;height:auto}
      .paper-half{position:absolute;top:0;height:100%}
      .blank-paper{position:absolute;inset-block:0;left:0;margin-block:auto;background:#fff;pointer-events:none}
    `;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
    const book = document.createElement('div');
    book.className = 'book';
    host.setAttribute('aria-hidden','true');
    const backdrop = document.createElement('img');
    backdrop.className = 'cover-background';
    backdrop.alt = '';
    backdrop.hidden = true;
    root.append(backdrop,book);

    const nativeStyle = new CSSStyleSheet();
    nativeStyle.replaceSync(`:has(> comic-spread-reader:is([data-active],[data-initializing])) > :not(comic-spread-reader) { opacity: 0 !important; } html[data-comic-spread-cover-probe] [data-testid="all-pages-backdrop"] { opacity: 0 !important; pointer-events: none !important; }
      [data-comic-spread-native-zoom]{display:none!important}
      :has(> * > comic-spread-reader[data-initializing]) :is([aria-label="Fast page navigation"],button[aria-label="All Pages"]){visibility:hidden}
      #viewer-more-menu .comic-spread-settings{border-top:1px solid #ffffff26;margin-top:4px;padding-top:3px}
      #viewer-more-menu .comic-spread-settings button{justify-content:space-between;width:100%;gap:12px}
      #viewer-more-menu .comic-spread-switch{position:relative;display:inline-block;flex:0 0 36px;height:21px;border-radius:999px;background:#696970;transition:background .15s ease}
      #viewer-more-menu .comic-spread-switch::after{content:"";position:absolute;top:2px;left:2px;width:17px;height:17px;border-radius:50%;background:white;box-shadow:0 1px 3px #0006;transition:transform .15s ease}
      #viewer-more-menu [aria-checked="true"] .comic-spread-switch{background:#21864a}
      #viewer-more-menu [aria-checked="true"] .comic-spread-switch::after{transform:translateX(15px)}
      @media (prefers-reduced-motion:reduce){
        #viewer-more-menu .comic-spread-switch,#viewer-more-menu .comic-spread-switch::after{transition:none}
      }
  `);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets,nativeStyle];
    host.setAttribute('data-initializing','');
    imageLayer.append(host);

    const lifetime = new AbortController();
    const {signal} = lifetime;
    let index = null;
    let spread = [];
    let busy = false;
    let animation = null;
    let nativeClick = false;
    let nativePage = null;
    const background = {
      title:'Background',
      enabledKey:'comic-spread:cover-background',
      enabled:false,render() { paintBackground(); if (background.enabled) loadCover(); }
    };
    const spine = {
      title:'Spine Shadow',
      enabledKey:'comic-spread:spine-shadow',
      enabled:true,render:paintSpine
    };
    for (const setting of [background,spine]) {
      try {
        const saved = localStorage.getItem(setting.enabledKey);
        if (saved !== null) setting.enabled = saved === 'enabled';
      } catch {}
    }
    function paintSpine() {
      host.toggleAttribute('data-spine',spine.enabled);
    }
    paintSpine();
    let coverSource = '';
    let coverTask = null;
    let menuItem = null;
    const coverDialog = () => document.querySelector('[role="dialog"][aria-label="All Pages"]');

    function rememberCover(image) {
      if (!image || coverSource) return;
      const url = image.currentSrc || image.getAttribute('src');
      if (url) {
        coverSource = url;
        if (background.enabled) paintBackground();
      }
    }

    function paintBackground() {
      const visible = background.enabled && !!coverSource;
      host.toggleAttribute('data-background',visible);
      if (visible && backdrop.getAttribute('src') !== coverSource) backdrop.src = coverSource;
      backdrop.hidden = !visible;
    }

    function loadCover(before) {
      if (coverTask) return coverTask;
      if (signal.aborted || (!before && (!background.enabled || coverSource))) return;
      const cover = current();
      if (cover && pageNumber(cover) === 1) {
        rememberCover(cover);
        if (!before) return;
      }
      const existingDialog = coverDialog();
      const button = document.querySelector('button[aria-label="All Pages"]');
      if (!existingDialog && !button) return;

      const focusBefore = document.activeElement;
      const html = document.documentElement;
      if (!existingDialog) html.setAttribute('data-comic-spread-cover-probe','');
      let resolveTask;
      const task = new Promise(resolve => { resolveTask = resolve; });
      coverTask = task;
      let ownDialog;
      let timer;
      const finish = () => {
        watch.disconnect();
        document.removeEventListener('load',inspect,true);
        clearTimeout(timer);
        signal.removeEventListener('abort',finish);
        if (ownDialog?.isConnected) {
          const restoreFocus = ownDialog.contains(document.activeElement);
          ownDialog.querySelector('[data-testid="all-pages-close"]')?.click();
          if (restoreFocus && focusBefore?.isConnected) focusBefore.focus({preventScroll:true});
        }
        html.removeAttribute('data-comic-spread-cover-probe');
        coverTask = null;
        resolveTask();
      };
      function inspect() {
        const dialog = coverDialog();
        if (!dialog) return;
        if (!existingDialog) ownDialog = dialog;
        rememberCover(dialog.querySelector('button[aria-label="Page 1"] img'));
        let waiting = false;
        for (let number = (before || 2)-1;number > 1;number--) {
          if (!landscape.has(number)) {
            const thumb = dialog.querySelector('button[aria-label="Page ' + number + '"] img');
            if (thumb?.naturalWidth && thumb.naturalHeight) {
              landscape.set(number,isWide(thumb));
            } else if (thumb) {
              thumb.loading = 'eager';
              waiting = true;
            }
          }
          if (landscape.get(number)) break;
        }
        if (!waiting && (before || coverSource)) finish();
      }
      const watch = new MutationObserver(inspect);
      watch.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src','srcset']});
      document.addEventListener('load',inspect,true);
      signal.addEventListener('abort',finish,{once:true});
      timer = setTimeout(finish,before ? 1600 : 3500);
      if (!existingDialog) button.click();
      inspect();
      return task;
    }

    function updateMenu() {
      const menu = document.querySelector('#viewer-more-menu[role="menu"]');
      if (!menu || menu.contains(menuItem)) return;
      const sample = menu.querySelector('button[role="menuitem"]');
      if (!sample) return;

      const settings = document.createElement('div');
      for (const setting of [background,spine]) {
        const group = document.createElement('div');
        group.className = 'comic-spread-settings';
        group.setAttribute('role','group');
        group.setAttribute('aria-label',setting.title + ' settings');

        const button = document.createElement('button');
        button.type = 'button';
        button.className = sample.className;
        button.setAttribute('role','menuitemcheckbox');
        button.setAttribute('aria-label',setting.title);
        button.tabIndex = -1;
        const label = document.createElement('span');
        label.className = sample.querySelector('span')?.className || '';
        label.textContent = setting.title;
        const track = document.createElement('span');
        track.className = 'comic-spread-switch';
        track.setAttribute('aria-hidden','true');
        button.append(label,track);

        group.append(button);
        settings.append(group);
        button.setAttribute('aria-checked',String(setting.enabled));

        button.addEventListener('click',event => {
          event.stopPropagation();
          setting.enabled = !setting.enabled;
          try { localStorage.setItem(setting.enabledKey,setting.enabled ? 'enabled' : 'disabled'); } catch {}
          button.setAttribute('aria-checked',String(setting.enabled));
          setting.render();
        },{signal});
      }

      menuItem = settings;
      menu.append(settings);
    }

    const landscape = new Map();
    const isWide = image => image.naturalWidth / image.naturalHeight >= 1.18;
    let last = null;

    async function spreadStart(number) {
      if (number <= 1) return number;
      const active = current();
      if (active && pageNumber(active) === number && active.naturalWidth && active.naturalHeight) {
        landscape.set(number,isWide(active));
      }
      if (!landscape.has(number)) await reach(number);
      if (landscape.get(number)) return number;

      let anchor = number-1;
      while (anchor > 1 && landscape.get(anchor) === false) anchor--;
      if (anchor > 1 && !landscape.has(anchor)) await loadCover(number);
      // Thumbnails can be unavailable. Use the nearest known wide page in that case.
      anchor = number-1;
      while (anchor > 1 && !landscape.get(anchor)) anchor--;
      const firstPortrait = anchor+1;
      return number-(number-firstPortrait)%2;
    }

    const nativeZoomButton = () => imageLayer.parentElement?.querySelector(
      'button:not([data-comic-zoom]):is([aria-label="Zoom"],[aria-label="Zoom out"])'
    );
    const siteZoomed = () => nativeZoomButton()?.getAttribute('aria-pressed') === 'true';
    const smartPanel = () => !!document.querySelector('[data-testid="smart-panel-toggle"][aria-pressed="true"]');
    const nativeMode = () => siteZoomed() || smartPanel();

    let zoomSide;
    let zoomChanging = false;
    let zoomOriginal;
    let zoomButtons = [];
    const bookIcon = (right,selected) => '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><g' +
      (right ? ' transform="translate(24 0) scale(-1 1)"' : '') +
      '><path fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round" d="M12 6Q7.7 3.4 2 5v13q5.7-1.6 10 1 4.3-2.6 10-1V5q-5.7-1.6-10 1v13M3.7 4.7v12.9M20.3 4.7v12.9M18.6 4.5v12.9"/>' +
      '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5 4.5Q8.8 4 12 6v13q-3.2-2-7-1.5z ' +
      (selected ? 'M5.8 10.9h5.4v1.2H5.8z' : 'M7.9 8.8h1.2v2.1h2.1v1.2H9.1v2.1H7.9v-2.1H5.8v-1.2h2.1z') +
      '"/></g></svg>';

    function setSiteZoom(enabled) {
      if (siteZoomed() === enabled) return Promise.resolve();
      const control = nativeZoomButton();
      if (!control || control.disabled) return Promise.reject(new Error('Zoom is unavailable'));
      return new Promise((resolve,reject) => {
        const observer = new MutationObserver(check);
        const timer = setTimeout(() => finish(new Error('Zoom did not respond')),1500);
        function finish(error) {
          observer.disconnect();
          clearTimeout(timer);
          signal.removeEventListener('abort',abort);
          if (error) reject(error);
          else resolve();
        }
        function abort() { finish(new Error('Reader closed')); }
        function check() { if (siteZoomed() === enabled) finish(); }
        signal.addEventListener('abort',abort,{once:true});
        observer.observe(imageLayer.parentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed','aria-label']});
        control.click();
        check();
      });
    }

    function resetTop() {
      for (let node = current()?.parentElement; node; node = node.parentElement) {
        if (node.scrollTop) node.scrollTo({top:0,behavior:'instant'});
        if (node === imageLayer.parentElement) break;
      }
    }

    // Native zoom centers the image with a transform, independently of scrollTop.
    let aligned, offset = 0, drag;
    const alignment = new MutationObserver(positionPage);
    const dimensions = new ResizeObserver(positionPage);
    function releasePage() {
      alignment.disconnect();
      dimensions.disconnect();
      aligned?.style.removeProperty('translate');
      aligned = drag = undefined;
      offset = 0;
    }
    function positionPage() {
      if (!aligned) return;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(aligned).transform);
      const limit = Math.max(0,aligned.offsetHeight * matrix.d - imageLayer.clientHeight);
      offset = Math.max(0,Math.min(limit,offset));
      const correction = -matrix.f-offset;
      const previous = parseFloat(aligned.style.translate.split(' ')[1] || '0');
      if (Math.abs(previous-correction) > .02) aligned.style.translate = '0px ' + correction + 'px';
    }
    function alignPage(image) {
      releasePage();
      if (!image) return;
      aligned = image;
      alignment.observe(image,{attributes:true,attributeFilter:['style','src']});
      dimensions.observe(image);
      dimensions.observe(imageLayer);
      positionPage();
    }
    signal.addEventListener('abort',releasePage,{once:true});
    const onSurface = event => aligned && !zoomChanging &&
      (imageLayer.contains(event.target) || event.target.closest('[data-testid^="click-zone"]'));
    window.addEventListener('wheel',event => {
      if (!onSurface(event) || event.ctrlKey || !event.deltaY) return;
      offset += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? imageLayer.clientHeight : 1);
      positionPage();
      event.preventDefault();
      event.stopImmediatePropagation();
    },{signal,capture:true,passive:false});
    window.addEventListener('pointerdown',event => {
      if (onSurface(event) && event.button === 0) drag = {id:event.pointerId,y:event.clientY};
    },{capture:true,signal});
    window.addEventListener('pointermove',event => {
      if (drag?.id !== event.pointerId) return;
      offset += drag.y-event.clientY;
      drag.y = event.clientY;
      positionPage();
    },{capture:true,signal});
    for (const type of ['pointerup','pointercancel']) window.addEventListener(type,() => {
      drag = undefined;
    },{capture:true,signal});

    const toolbarHidden = () => !!nativeZoomButton()?.closest('[aria-hidden="true"]');
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
    async function changeZoom(side, target = index + (side === 'right' ? 1 : 0)) {
      if (busy || zoomChanging || smartPanel() || !spread.length || signal.aborted) return;
      const exiting = side === zoomSide && side !== 'navigate';
      const switching = zoomSide && !exiting;
      const outside = target < index || target > last;
      const keepToolbar = !toolbarHidden();
      let preview;
      zoomChanging = true;
      resetTop();
      host.setAttribute('data-active','');
      releasePage();
      if (switching) {
        host.setAttribute('data-zoom-switch','');
        preview = (spread[target-index] || current() || spread[0]).cloneNode(false);
        preview.className = 'zoom-preview';
        preview.removeAttribute('style');
        root.append(preview);
      }
      try {
        if (exiting) {
          await setSiteZoom(false);
          zoomSide = undefined;
          if (current() && pageNumber(current()) !== target) await reach(target);
          sizeBook();
        } else {
          if (outside) {
            await setSiteZoom(false);
            await show(target);
            if (target < index || target > last) throw new Error('Page unavailable');
          }
          if (!current() || pageNumber(current()) !== target) {
            try {
              await reach(target,true);
            } catch (error) {
              if (!siteZoomed() || signal.aborted) throw error;
              await setSiteZoom(false);
              await reach(target);
            }
          }
          if (signal.aborted) return;
          await setSiteZoom(true);
          alignPage(current());
          zoomSide = isWide(spread[0]) || isCenteredSingle(spread,index) ? 'single' :
            target === index ? 'left' : 'right';
        }
        resetTop();
        await nextFrame();
        resetTop();
        await nextFrame();
        resetTop();
        const active = current();
        if (active) nativePage = pageNumber(active);
        if (keepToolbar && toolbarHidden() && !signal.aborted) {
          imageLayer.parentElement?.querySelector('[aria-label="Toggle UI"]')?.click();
        }
      } catch (error) {
        if (!signal.aborted) console.warn('Comic Spread:',error.message);
        if (!siteZoomed()) zoomSide = undefined;
      } finally {
        zoomChanging = false;
        preview?.remove();
        host.removeAttribute('data-zoom-switch');
        if (!signal.aborted) reconcile();
      }
    }

    function restoreZoomButton() {
      for (const button of zoomButtons) button.remove();
      zoomButtons = [];
      zoomOriginal?.removeAttribute('data-comic-spread-native-zoom');
      zoomOriginal = undefined;
    }

    function updateZoomButtons() {
      const original = nativeZoomButton();
      if (!original || !spread.length || smartPanel() || (siteZoomed() && !zoomSide)) {
        restoreZoomButton();
        return;
      }
      const sides = isWide(spread[0]) || isCenteredSingle(spread,index) ? ['single'] : ['left','right'];
      if (zoomOriginal !== original || zoomButtons.length !== sides.length || zoomButtons.some(button => !button.isConnected)) {
        restoreZoomButton();
        zoomOriginal = original;
        original.setAttribute('data-comic-spread-native-zoom','');
        zoomButtons = sides.map(side => {
          const button = original.cloneNode(false);
          button.removeAttribute('data-comic-spread-native-zoom');
          button.removeAttribute('id');
          button.dataset.comicZoom = '';
          button.addEventListener('click',event => {
            event.stopPropagation();
            void changeZoom(side);
          },{signal});
          return button;
        });
        original.after(...zoomButtons);
      }
      zoomButtons.forEach((button,i) => {
        const side = sides[i];
        const selected = zoomSide === side;
        const state = side + ':' + selected;
        button.disabled = original.disabled || (side === 'right' && !spread[1]);
        if (button.dataset.comicZoom === state) return;
        button.dataset.comicZoom = state;
        const page = side === 'single' ? 'page' : side + ' page';
        const label = selected ? 'Zoom out ' + page : 'Zoom ' + page;
        button.setAttribute('aria-label',label);
        button.setAttribute('aria-pressed',String(selected));
        button.title = label;
        // Keep the viewer's global SVG fill and stroke rules outside the icon.
        const icon = document.createElement('span');
        icon.style.cssText = 'all:initial;display:flex;color:white;pointer-events:none';
        icon.attachShadow({mode:'open'}).innerHTML = bookIcon(side === 'right',selected);
        button.replaceChildren(icon);
      });
    }

    function close() {
      if (signal.aborted) return;
      lifetime.abort();
      animation?.cancel();
      resize.disconnect();
      restoreZoomButton();
      sync.disconnect();
      menuItem?.remove();
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== nativeStyle);
      host.remove();
    }
    host.addEventListener('close-reader',close,{signal});

    function readPage(number,probeZoom=false) {
      return new Promise((resolve,reject) => {
        let timer;
        const settle = (error,image) => {
          clearTimeout(timer);
          observer.disconnect();
          document.removeEventListener('load',check,true);
          signal.removeEventListener('abort',abort);
          if (error) reject(error);
          else resolve(image);
        };
        const abort = () => settle(new Error('Reader closed'));
        function check() {
          if (location.pathname !== route) return abort();
          const image = current();
          if (image && pageNumber(image) === number && image.complete && image.naturalWidth) {
            if (number === 1) rememberCover(image);
            const copy = new Image();
            copy.alt = 'Page ' + number;
            copy.src = image.currentSrc || image.src;
            settle(null,copy);
          }
        }
        const observer = new MutationObserver(check);
        observer.observe(document.body,{subtree:true, childList:true, attributes:true, attributeFilter:['src','alt']});
        document.addEventListener('load',check,true);
        signal.addEventListener('abort',abort,{once:true});
        const timeout = () => settle(new Error('Page load timed out. Please try again.'));
        timer = probeZoom ? setTimeout(() => {
          if (current() && pageNumber(current()) === number) timer = setTimeout(timeout,6500);
          else timeout();
        },500) : setTimeout(timeout,7000);
        check();
      });
    }

    async function reach(number,allowZoom=false) {
      while (!signal.aborted && location.pathname === route && !smartPanel() && (allowZoom || !siteZoomed())) {
        const visible = current();
        if (!visible) throw new Error('Current page unavailable.');
        const active = pageNumber(visible);
        if (active === number) {
          const copy = await readPage(number);
          await copy.decode();
          landscape.set(number,isWide(copy));
          return copy;
        }
        const forward = active < number;
        const step = forward ? 1 : -1;
        // Site chrome may be hidden, but the reading surface still provides two navigation zones.
        const labels = forward ? ['Next page','Next'] : ['Previous page','Previous'];
        const control = labels.map(label => document.querySelector('[aria-label="' + label + '"]'))
          .find(element => element && !element.disabled && element.getAttribute('aria-disabled') !== 'true');
        if (!control) throw new Error('Page controls unavailable.');
        const moved = readPage(active + step,allowZoom && siteZoomed());
        nativeClick = true;
        try {
          control.click();
        } finally {
          nativeClick = false;
        }
        await moved;
      }
      throw new Error('Reader closed.');
    }

    function isCenteredSingle(images,number) {
      return (number === 1 || number === total) && images.length === 1 && !isWide(images[0]);
    }

    const regularPageRatio = .655;

    function bookSize(images,number) {
      const single = isCenteredSingle(images,number);
      const pageRatio = single ? images[0].naturalWidth / images[0].naturalHeight : regularPageRatio;
      const availableWidth = Math.max(0,imageLayer.clientWidth - 16);
      const availableHeight = Math.max(0,imageLayer.clientHeight - 16);
      const height = Math.min(availableHeight,availableWidth / (pageRatio * (single ? 1 : 2)));
      // Keep the two page slots as the coordinate system even when only one is visible.
      return {width:height * 2 * pageRatio,height};
    }

    function applyBookSize({width,height}) {
      book.style.setProperty('--book-width',width + 'px');
      book.style.setProperty('--book-height',height + 'px');
    }

    function spineInset(images,{width,height}) {
      if (!height) return 0;
      // The shared seam ends at the shorter rendered artwork, including object-fit letterboxing.
      const commonHeight = Math.min(height,...images.map(image => width*image.naturalHeight/(2*image.naturalWidth)));
      return (height-commonHeight)*50/height;
    }

    function sizeBook() {
      if (animation || !spread.length) return;
      const size = bookSize(spread,index);
      applyBookSize(size);
      book.style.setProperty('--spine-inset',spineInset(spread,size) + '%');
    }
    const resize = new ResizeObserver(sizeBook);
    resize.observe(imageLayer);

    function place(image,className) {
      const element = document.createElement('div');
      element.className = className;
      if (image) {
        const copy = image.cloneNode();
        copy.alt = '';
        element.append(copy);
      }
      return element;
    }
    function blankPaper(companion) {
      const paper = place(null,'blank-paper');
      const ratio = companion.naturalWidth/companion.naturalHeight;
      paper.style.width = Math.min(1,ratio/regularPageRatio)*100 + '%';
      paper.style.height = Math.min(1,regularPageRatio/ratio)*100 + '%';
      return paper;
    }

    function staticPages(images, number) {
      if (isWide(images[0])) return [place(images[0],'page wide')];
      if (isCenteredSingle(images,number)) return [place(images[0],'page center')];
      const right = place(images[1],'page right');
      if (!images[1]) right.append(blankPaper(images[0]));
      return [place(images[0],'page left'),right];
    }

    async function flip(target, incoming, direction) {
      if (!spread.length || !direction || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const forward = direction > 0;
      const earlier = forward ? spread : incoming;
      const later = forward ? incoming : spread;
      const earlierWide = isWide(earlier[0]);
      const earlierPage = forward ? index : target;
      const laterPage = forward ? target : index;
      const opensCover = isCenteredSingle(earlier,earlierPage);
      const endsSingle = isCenteredSingle(later,laterPage);
      const earlierSize = bookSize(earlier,earlierPage);
      const laterSize = bookSize(later,laterPage);
      const laterWide = isWide(later[0]);
      const earlierNeedsBlank = earlier.length === 1 && !opensCover && !earlierWide;
      const laterNeedsBlank = later.length === 1 && !laterWide && !endsSingle;
      const left = place(opensCover ? null : earlier[0],earlierWide ? 'page half left' : 'page left');
      const right = place(laterWide ? later[0] : later[1],laterWide ? 'page half right' : 'page right');
      if (laterNeedsBlank) right.append(blankPaper(later[0]));
      const rightReveal = earlierNeedsBlank && right.firstElementChild ? [] : null;
      const stack = document.createElement('div');
      stack.className = 'stack';
      const leaf = document.createElement('div');
      leaf.className = 'leaf';
      leaf.setAttribute('aria-hidden','true');
      if (!earlierSize.width || !earlierSize.height || !laterSize.width || !laterSize.height) return;
      const ambient = background.enabled && coverSource ? place(null,'turn-ambient') : null;
      const hadSpine = earlier.length === 2 || earlierNeedsBlank;
      const hasSpine = later.length === 2 || laterNeedsBlank;
      const seam = spine.enabled && (hadSpine || hasSpine) ? place(null,'turn-spine') : null;
      const flatLayer = seam ? place(null,'turn-flat') : null;
      const flatSeam = flatLayer ? place(null,'turn-spine') : null;
      if (flatLayer) flatLayer.append(flatSeam);
      const receivers = [];
      if (ambient || spine.enabled) {
        for (const [page,side] of [[left,-1],[right,1]]) {
          if (!page.firstElementChild) continue;
          const cast = place(null,'turn-cast');
          page.append(cast);
          receivers.push({cast,side,frames:[]});
        }
      }
      if (ambient) stack.append(ambient);
      stack.append(left,right);
      if (seam) stack.append(seam);
      stack.append(leaf);
      if (flatLayer) book.replaceChildren(stack,flatLayer);
      else book.replaceChildren(stack);
      applyBookSize(earlierSize);
      const width = earlierSize.width / 2;
      const strips = 22;
      const stripWidth = width / strips;
      const frameCount = 45;
      const timing = {duration:720,easing:'cubic-bezier(.44,.04,.24,1)',fill:'both',direction:forward?'normal':'reverse'};
      const creaseWidth = Math.max(23.4,Math.min(67.6,earlierSize.width*.065))/2;
      const creaseFrames = [];
      const groundFrames = [];
      const flatFrames = [];
      // A full-width illustration has no seam of its own. Keep the other spread's height during the fade.
      const fromInset = hadSpine ? spineInset(earlier,earlierSize) : spineInset(later,laterSize);
      const toInset = hasSpine ? spineInset(later,laterSize) : fromInset;
      function face(image,side,sampleOffset,wide,nearHinge,companion) {
        const element = place(image,'face '+side+(wide ? ' wide-texture' : ''));
        if (companion) {
          const sheet = place(null,'paper-half');
          sheet.style.width = width + 'px';
          sheet.style.left = -sampleOffset + 'px';
          sheet.append(blankPaper(companion));
          element.append(sheet);
        } else if (image) {
          const texture = element.firstElementChild;
          texture.style.width = (wide ? 2*width : width) + 'px';
          texture.style.left = -(sampleOffset+(wide && side === 'front' ? width : 0)) + 'px';
        }
        const source = image || companion;
        if (source && seam && nearHinge) {
          // Carry the fold shading on the paper as its face lifts above the spine.
          const crease = place(null,'turn-crease');
          const paintedHeight = Math.min(earlierSize.height,(wide ? 2*width : width)*source.naturalHeight/source.naturalWidth);
          crease.style.insetBlock = (earlierSize.height-paintedHeight)/2 + 'px';
          crease.style.backgroundSize = width + 'px 100%';
          crease.style.backgroundPositionX = -sampleOffset + 'px';
          crease.style.setProperty('--crease-width',creaseWidth + 'px');
          element.append(crease);
        }
        return element;
      }
      const panels = Array.from({length:strips},(_,i) => {
        const strip = document.createElement('div');
        strip.className = 'strip';
        // Overlap neighbouring slices by a subpixel to hide antialiasing gaps.
        const sliceWidth = i === strips-1 ? stripWidth : stripWidth+.8;
        strip.style.width = sliceWidth + 'px';
        const frontImage = opensCover || earlierWide ? earlier[0] : earlier[1];
        const nearHinge = i*stripWidth < creaseWidth;
        const front = face(frontImage,'front',i*stripWidth,earlierWide,nearHinge,earlierNeedsBlank ? earlier[0] : null);
        const back = face(later[0],'back',width-i*stripWidth-sliceWidth,laterWide,nearHinge);
        strip.append(front,back);
        leaf.append(strip);
        return {strip,frames:[],shadows:[]};
      });
      // Integrate the angle of each section along the width, so adjoining strips stay connected.
      for (let frame=0;frame<=frameCount;frame++) {
        const progress = frame / frameCount;
        const lift = Math.sin(Math.PI*progress);
        if (seam) {
          const inset = (fromInset + (toInset-fromInset)*progress) + '%';
          const strength = .84*((hadSpine ? 1-progress : 0) + (hasSpine ? progress : 0));
          const distanceFromRest = Math.min(progress,1-progress);
          const flatShare = Math.max(0,Math.min(1,(.22-distanceFromRest)/.14));
          const over = strength*flatShare;
          // Keep the composite density stable as the stationary and paper shadows crossfade.
          const under = (strength-over)/(1-over);
          flatFrames.push({top:inset,bottom:inset,opacity:over});
          groundFrames.push({top:inset,bottom:inset,opacity:under});
          creaseFrames.push({opacity:under});
        }
        let x = 0;
        let z = 0;
        for (const [i,panel] of panels.entries()) {
          const angle = Math.PI*progress + .86*lift*(i/(strips-1)-.45);
          panel.frames.push({transform:'translate3d('+x+'px,0,'+z+'px) rotateY('+(-angle)+'rad)'});
          panel.shadows.push({filter:'brightness(' + (1-.36*lift*(.3+.7*Math.abs(Math.sin(angle)))) + ')'});
          x += stripWidth*Math.cos(angle);
          z += stripWidth*Math.sin(angle);
        }
        if (rightReveal) {
          // The uncovered area starts at the outer edge of the new right page.
          // Suppress an early half-spread by exposing only what the leaf has cleared.
          const covered = 100*Math.min(1,Math.max(0,x/width));
          rightReveal.push({clipPath:'inset(0 0 0 ' + (frame === 0 ? 100 : covered) + '%)'});
        }
        // Project the raised leaf onto the exposed pages and soften the shadow as the leaf rises.
        const shadowCenter = .76*x + .14*z;
        const shadowScale = .19 + .47*lift;
        for (const receiver of receivers) {
          const offset = shadowCenter-receiver.side*width/2;
          receiver.frames.push({
            transform:'translateX(' + offset + 'px) scaleX(' + shadowScale + ')',
            opacity:.52*lift
          });
        }
      }
      for (const receiver of receivers) receiver.cast.animate(receiver.frames,timing);
      if (rightReveal) right.animate(rightReveal,timing);

      if (ambient) {
        ambient.animate([
          {left:opensCover ? 'calc(50% - 36px)' : '-36px',right:'-36px'},
          {left:'-36px',right:endsSingle ? 'calc(50% - 36px)' : '-36px'}
        ],timing);
      }
      if (seam) {
        seam.animate(groundFrames,timing);
        flatSeam.animate(flatFrames,timing);
      }
      for (const panel of panels) {
        panel.strip.animate(panel.frames,timing);
        for (const artwork of panel.strip.querySelectorAll('img,.blank-paper')) artwork.animate(panel.shadows,timing);
        for (const crease of panel.strip.querySelectorAll('.turn-crease')) crease.animate(creaseFrames,timing);
      }
      if (opensCover) {
        right.animate([{opacity:0},{opacity:0,offset:.24},{opacity:1,offset:.62},{opacity:1}],timing);
      }
      if (endsSingle) {
        left.animate([{opacity:1},{opacity:1,offset:.38},{opacity:0,offset:.76},{opacity:0}],timing);
      }
      const scaleX = laterSize.width / earlierSize.width;
      const scaleY = laterSize.height / earlierSize.height;
      const stackFrames = [
        {transform:'scale(1,1) translateX(' + (opensCover ? -25 : 0) + '%)'},
        {transform:'scale(' + scaleX + ',' + scaleY + ') translateX(' + (endsSingle ? 25 : 0) + '%)'}
      ];
      if (flatLayer) flatLayer.animate(stackFrames,timing);
      animation = stack.animate(stackFrames,timing);
      await animation.finished.catch(() => {});
      animation = null;
    }

    async function show(target,direction=0) {
      if (busy || signal.aborted || nativeMode() || target < 1 || target > total) return;
      busy = true;
      try {
        if (direction <= 0) target = await spreadStart(target);
        const firstImage = await reach(target);
        const images = [firstImage];
        if (target > 1 && target < total && !isWide(firstImage)) {
          if (!landscape.get(target + 1)) {
            const adjacent = await reach(target + 1);
            if (!isWide(adjacent)) images.push(adjacent);
            else await reach(target);
          }
        }
        if (signal.aborted) return;
        if (nativeMode()) return;
        await flip(target,images,direction);
        if (signal.aborted || nativeMode()) return;
        index = target;
        last = target + images.length - 1;
        spread = images;
        sizeBook();
        book.replaceChildren(...staticPages(spread,index));
        nativePage = last;
        host.setAttribute('data-active','');
        loadCover();
      } catch (error) {
        if (!signal.aborted && !nativeMode()) {
          console.warn('Comic Spread:',error.message);
          const visible = current();
          if (spread.length && visible && pageNumber(visible) >= index && pageNumber(visible) <= last) {
            // A native overlay may consume navigation without changing the page.
            nativePage = pageNumber(visible);
            host.setAttribute('data-active','');
          } else {
            failedImage = visible;
            close();
          }
        }
      } finally {
        host.removeAttribute('data-initializing');
        busy = false;
        if (!signal.aborted) reconcile();
      }
    }

    function onEndScreen() {
      if (last !== total) return false;
      return !document.querySelector('button[aria-label="All Pages"]') ||
        Array.from(document.querySelectorAll('section[aria-labelledby] h2'))
          .some(title => /^up next in series$/i.test(title.textContent.trim()) && title.getClientRects().length);
    }

    function turn(direction) {
      if (onEndScreen()) return false;
      if (zoomChanging) return true;
      if (zoomSide && siteZoomed() && !smartPanel()) {
        const target = index + (zoomSide === 'right' ? 1 : 0) + direction;
        if (target < 1 || target > total) return false;
        void changeZoom('navigate',target);
        return true;
      }
      if (nativeMode()) return false;
      if (busy) return true;
      if (index === null) return false;
      const target = direction > 0 ? last + 1 : index - 1;
      if (target < 1 || target > total) return false;
      void show(target,direction);
      return true;
    }

    function reconcile() {
      if (signal.aborted) return;
      if (location.pathname !== route) {
        close();
        return;
      }
      if (zoomChanging) return;
      if (nativeMode()) {
        host.removeAttribute('data-active');
        animation?.cancel();
        const visible = current();
        if (smartPanel()) releasePage();
        else if (zoomSide && visible && visible !== aligned) alignPage(visible);
        if (zoomSide && smartPanel()) zoomSide = undefined;
        if (zoomSide && visible && visible.complete && visible.naturalWidth && pageNumber(visible) !== nativePage) {
          const target = pageNumber(visible);
          nativePage = target;
          if (target < index || target > last) {
            void changeZoom('navigate',target);
            return;
          }
          resetTop();
          alignPage(visible);
          zoomSide = target === index ? 'left' : 'right';
        }
        if (!zoomSide) nativePage = null;
        updateZoomButtons();
        return;
      }
      if (zoomSide) {
        releasePage();
        resetTop();
        zoomSide = undefined;
        host.setAttribute('data-active','');
      }
      const image = current();
      if (busy || !image || !image.complete || !image.naturalWidth) return;
      const layer = image.parentElement?.parentElement;
      if (layer !== imageLayer) {
        close();
        queueMicrotask(applyWhenReady);
        return;
      }
      const number = pageNumber(image);
      updateZoomButtons();
      if (number !== nativePage) void show(number);
    }

    const sync = new MutationObserver(records => {
      if (records.some(record => record.target !== host && !root.contains(record.target))) {
        updateMenu();
        reconcile();
      }
    });
    sync.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src','alt','aria-pressed','aria-label']});
    document.addEventListener('load',reconcile,{capture:true,signal});
    window.addEventListener('popstate',reconcile,{signal});
    window.addEventListener('click',event => {
      if (nativeClick) return;
      const control = event.target instanceof Element && event.target.closest(
        '[aria-label="Previous page"],[aria-label="Next page"],[aria-label="Previous"],[aria-label="Next"]'
      );
      if (!control || !imageLayer.parentElement?.contains(control)) return;
      if (!turn(control.getAttribute('aria-label').startsWith('Next') ? 1 : -1)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },{capture:true,signal});
    window.addEventListener('keydown',event => {
      if (onEndScreen()) return;
      const menu = menuItem?.isConnected && menuItem.closest('#viewer-more-menu');
      if (menu) {
        if (menu.contains(event.target) && ['ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
          const items = [...menu.querySelectorAll('[role="menuitem"],[role="menuitemcheckbox"]')];
          const current = items.indexOf(event.target.closest('[role^="menuitem"],input'));
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length-1
            : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
          items[next]?.focus();
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        return;
      }
      if (zoomSide && event.key === 'Escape') {
        void changeZoom(zoomSide);
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        if (event.shiftKey || event.isComposing || event.defaultPrevented ||
            document.querySelector('dialog[open],[role="dialog"]:not([aria-hidden="true"])') ||
            (event.target instanceof Element && event.target.closest(
              'input,textarea,select,[contenteditable],[role="slider"],[role="menu"],[role="listbox"]'
            ))) return;
        const toggle = imageLayer.parentElement?.querySelector('[aria-label="Toggle UI"]');
        if (!toggle || !nativeZoomButton()) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat && toolbarHidden() === (event.key === 'ArrowUp')) toggle.click();
        return;
      }
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable],[role="dialog"],[role="slider"]')) return;
      if (!turn(event.key === 'ArrowRight' ? 1 : -1)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },{capture:true,signal});
    updateMenu();
    void show(pageNumber(start));
    return {route,host,imageLayer,close,reconcile};
  }

  let reader, failedImage;
  function applyWhenReady() {
    const route = location.pathname;
    // The end screen can replace the viewer without changing its URL.
    if (reader) {
      if (reader.route === route && reader.host.isConnected &&
          reader.host.parentElement === reader.imageLayer) return;
      if (reader.route !== route) failedImage = undefined;
      reader.close();
      reader = undefined;
    }
    if (!route.startsWith('/viewer/')) return;
    const start = current();
    if (!start || start === failedImage || !start.parentElement?.parentElement) return;
    const total = totalPages();
    if (!total) return;
    failedImage = undefined;
    reader = attachReader(route,start,total);
  }
  let retryFrame, retryTimer;
  function resumeReader() {
    failedImage = undefined;
    cancelAnimationFrame(retryFrame);
    clearTimeout(retryTimer);
    function check() {
      applyWhenReady();
      reader?.reconcile();
    }
    retryFrame = requestAnimationFrame(check);
    retryTimer = setTimeout(check,450);
  }
  const routeObserver = new MutationObserver(applyWhenReady);
  routeObserver.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['alt','src','hidden']});
  document.addEventListener('load',event => {
    if (!reader && event.target.matches?.('img[alt^="Page "]')) applyWhenReady();
  },true);
  window.addEventListener('pageshow',resumeReader);
  window.addEventListener('popstate',resumeReader);
  window.navigation?.addEventListener('navigatesuccess',resumeReader);
  applyWhenReady();
})();
