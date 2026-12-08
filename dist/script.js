(() => {
  'use strict';

  // Шапка: прозрачная над фото, плотная после прокрутки.
  // Порог с гистерезисом: включаемся после 40px, выключаемся ближе 8px.
  // С одним порогом 8px шапка мигала, когда колесо дрожало на границе.
  const header = document.querySelector('.header');
  if (header) {
    let solid = window.scrollY > 8;

    const renderHeader = () => {
      header.classList.toggle('is-scrolled', solid);
    };

    const onScroll = () => {
      const y = window.scrollY;
      const next = y > 8 ? solid || y > 40 : false;
      if (next === solid) return;
      solid = next;
      renderHeader();
    };

    renderHeader();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Появление блоков. Без JS контент виден: скрытие включает только класс .js.
  const els = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const initReveal = () => {
    if (!els.length) return;

    if (!('IntersectionObserver' in window) || reduced) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }

    let io = null;

    // Страховка: всё, что уже во вьюпорте, показываем без ожидания наблюдателя.
    const sweep = () => {
      els.forEach((el) => {
        if (el.classList.contains('is-in')) return;
        if (el.getBoundingClientRect().top < window.innerHeight) {
          el.classList.add('is-in');
        }
      });
    };

    try {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const rect = entry.boundingClientRect;
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
            } else if (rect.bottom < 0 || rect.top > window.innerHeight) {
              entry.target.classList.remove('is-in');
            }
          });
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.1 }
      );
      els.forEach((el) => io.observe(el));
    } catch (err) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }

    sweep();

    if (window.location.hash) requestAnimationFrame(sweep);
    window.addEventListener('hashchange', () => requestAnimationFrame(sweep));
    window.addEventListener('load', () => {
      sweep();
      setTimeout(sweep, 1200);
    });
  };

  initReveal();

  // Флаг для страховки в <head>: reveal готов, блоки можно оставлять скрытыми.
  window.dt126 = true;

  // Карусель «Фото работ»: по одному слайду, автолистание только во вьюпорте.
  const carousel = document.querySelector('[data-carousel]');
  if (carousel) {
    const root = carousel.closest('.section--works') || carousel;
    const track = carousel.querySelector('[data-carousel-track]');

    if (track) {
      const slides = Array.prototype.slice.call(track.children);
      const prevBtn = root.querySelector('[data-carousel-prev]');
      const nextBtn = root.querySelector('[data-carousel-next]');
      const indexEl = root.querySelector('[data-carousel-index]');
      const motionQuery = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

      let timer = null;
      let settleTimer = 0;
      let inView = false;
      let hovering = false;
      let holdUntil = 0;
      let pendingIndex = 0;
      let targetLeft = null;

      const step = () => {
        if (slides.length < 2) return slides[0] ? slides[0].getBoundingClientRect().width : 0;
        return slides[1].getBoundingClientRect().left - slides[0].getBoundingClientRect().left;
      };
      const maxScroll = () => track.scrollWidth - track.clientWidth;
      const padLeft = () => parseFloat(getComputedStyle(track).paddingLeft) || 0;
      const currentIndex = () => {
        const half = step() * 0.5;
        let best = 0;
        slides.forEach((slide, i) => {
          if (slide.offsetLeft - padLeft() <= track.scrollLeft + half) best = i;
        });
        return best;
      };
      const renderUi = (i) => {
        if (indexEl) indexEl.textContent = String(i + 1);
        if (prevBtn) prevBtn.disabled = i === 0;
        if (nextBtn) nextBtn.disabled = i === slides.length - 1;
      };
      const goTo = (i, instant) => {
        const next = Math.max(0, Math.min(i, slides.length - 1));
        pendingIndex = next;
        targetLeft = Math.min(next * step(), maxScroll());

        // Плавно, если не просили мгновенно и человек не отключил движение.
        const smooth = !instant && !(motionQuery && motionQuery.matches);
        track.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
        renderUi(next);

        // Пока едем, счётчик показывает выбранный слайд, а не промежуточный.
        // scrollend точнее таймера; таймер нужен там, где события ещё нет.
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(
          () => {
            targetLeft = null;
            updateUi();
          },
          smooth ? 800 : 0
        );
      };
      const updateUi = () => {
        if (targetLeft !== null) return;
        pendingIndex = currentIndex();
        renderUi(pendingIndex);
      };
      const advance = () => {
        // С конца возвращаемся в начало без проезда через все девять кадров.
        if (pendingIndex >= slides.length - 1 || track.scrollLeft >= maxScroll() - 4) goTo(0, true);
        else goTo(pendingIndex + 1);
      };
      const start = () => {
        if (timer || (motionQuery && motionQuery.matches)) return;
        timer = window.setInterval(() => {
          if (!inView || hovering || document.hidden || Date.now() < holdUntil) return;
          advance();
        }, 3500);
      };
      const stop = () => {
        if (timer) {
          window.clearInterval(timer);
          timer = null;
        }
      };
      const hold = (ms) => {
        holdUntil = Date.now() + ms;
      };

      if (prevBtn) {
        prevBtn.addEventListener('click', () => {
          hold(6000);
          goTo(pendingIndex - 1);
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          hold(6000);
          goTo(pendingIndex + 1);
        });
      }

      let raf = 0;
      track.addEventListener(
        'scroll',
        () => {
          if (raf) return;
          raf = window.requestAnimationFrame(() => {
            raf = 0;
            updateUi();
          });
        },
        { passive: true }
      );
      if ('onscrollend' in window) {
        track.addEventListener('scrollend', () => {
          if (targetLeft === null) return;
          window.clearTimeout(settleTimer);
          targetLeft = null;
          updateUi();
        });
      }
      track.addEventListener(
        'pointerdown',
        () => {
          targetLeft = null;
          hold(8000);
        },
        { passive: true }
      );
      track.addEventListener(
        'wheel',
        () => {
          targetLeft = null;
        },
        { passive: true }
      );
      track.addEventListener('focus', () => {
        hovering = true;
      });
      track.addEventListener('blur', () => {
        hovering = false;
      });

      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              inView = entry.isIntersecting;
            });
            if (inView) start();
            else stop();
          },
          { threshold: 0.25 }
        );
        io.observe(carousel);
      } else {
        start();
      }

      updateUi();
      window.addEventListener('resize', updateUi);
    }
  }

  // Согласие на cookie. Сайт сам cookie не ставит: единственный внешний
  // элемент — карта Яндекса, и она грузится только после решения посетителя.
  const CONSENT_KEY = 'dt126_cookie';
  const banner = document.querySelector('[data-cookie]');
  const map = document.querySelector('[data-map]');

  const readChoice = () => {
    try {
      return window.localStorage.getItem(CONSENT_KEY);
    } catch (err) {
      return null;
    }
  };
  const saveChoice = (value) => {
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
    } catch (err) {
      /* приватный режим: выбор действует до перезагрузки */
    }
  };

  const loadMap = () => {
    if (!map || map.classList.contains('is-loaded')) return;
    const src = map.getAttribute('data-map-src');
    if (!src) return;

    const frame = document.createElement('iframe');
    frame.className = 'map__frame';
    frame.src = src;
    frame.title = map.getAttribute('data-map-title') || 'Карта';
    frame.loading = 'lazy';
    frame.setAttribute('allowfullscreen', '');
    frame.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
    map.appendChild(frame);
    map.classList.add('is-loaded');
  };

  const hideBanner = () => {
    if (banner) banner.hidden = true;
  };

  if (banner) {
    const choice = readChoice();
    if (!choice) banner.hidden = false;
    else if (choice === 'all') loadMap();

    banner.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-cookie-action]');
      if (!btn) return;
      const value = btn.getAttribute('data-cookie-action');
      saveChoice(value);
      hideBanner();
      if (value === 'all') loadMap();
    });
  }

  const mapBtn = document.querySelector('[data-map-load]');
  if (mapBtn) {
    mapBtn.addEventListener('click', () => {
      saveChoice('all');
      hideBanner();
      loadMap();
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-cookie-settings]'), (el) => {
    el.addEventListener('click', () => {
      try {
        window.localStorage.removeItem(CONSENT_KEY);
      } catch (err) {
        /* хранилище недоступно — баннер всё равно покажем */
      }
      if (banner) {
        banner.hidden = false;
        const first = banner.querySelector('button');
        if (first) first.focus();
      }
    });
  });

  // Год в подвале.
  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
