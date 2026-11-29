'use strict';
const $ = selector => document.querySelector(selector);
const strings = window.IKEA_I18N;
const market = document.documentElement.dataset.market === 'bh' ? 'bh' : 'sa';
let language = 'en';
try { if (localStorage.getItem('prompted-language') === 'ar') language = 'ar'; } catch {}
const requestedLanguage = new URLSearchParams(location.search).get('lang');
if (['en','ar'].includes(requestedLanguage)) language = requestedLanguage;
const t = key => strings[language][key] ?? strings.en[key] ?? key;
let toastTimer;
function notify(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 4000);
}
function setLanguage(next, persist = true) {
  language = next === 'ar' ? 'ar' : 'en';
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  for (const [data, attribute] of [['i18nLabel','aria-label'],['i18nPlaceholder','placeholder'],['i18nAlt','alt']]) {
    document.querySelectorAll(`[data-${data.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}]`).forEach(el => el.setAttribute(attribute,t(el.dataset[data])));
  }
  document.querySelectorAll('[data-ikea-en]').forEach(element => {
    const url = element.dataset[language === 'ar' ? 'ikeaAr' : 'ikeaEn'];
    element.setAttribute(element.tagName === 'FORM' ? 'action' : 'href', url);
  });
  document.querySelectorAll('[data-i18n="language"]').forEach(element => {
    element.textContent = `${market.toUpperCase()} | ${language === 'ar' ? 'العربية' : 'English'}`;
  });
  $('.ikea-home').setAttribute('aria-label', language === 'ar'
    ? (market === 'bh' ? 'ايكيا البحرين' : 'ايكيا السعودية')
    : (market === 'bh' ? 'IKEA Bahrain' : 'IKEA Saudi Arabia'));
  const prompt = window.IKEA_PROMPTS[language];
  $('#visible-prompt').textContent = prompt;
  $('#visible-prompt').dir = language === 'ar' ? 'rtl' : 'ltr';
  $('#prompt-text').value = prompt;
  $('#prompt-text').dir = language === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('.catalogue-download').forEach(link => {
    const name = `The-Prompted-Catalogue-${language.toUpperCase()}.pdf`;
    link.href = `/assets/${name}?v=15`;
    link.download = name;
  });
  document.querySelectorAll('[data-output-image]').forEach(image => {
    image.src = `assets/output-${image.dataset.outputImage}${language === 'ar' ? '-ar' : ''}.webp?v=15`;
  });
  const localizedURL = new URL(location.href);
  localizedURL.searchParams.set('lang', language);
  history.replaceState(null, '', localizedURL);
  $('.skip').href = `${location.pathname}${location.search}#main`;
  document.querySelectorAll('.language-toggle').forEach(button => button.setAttribute('aria-pressed', String(language === 'ar')));
  $('#toast').classList.remove('visible');
  renderRooms(); updateContactLanguage(); renderStep(); updateCurtain(); updatePaperLabels(); updatePromptExpansionLabel();
  if (persist) { try { localStorage.setItem('prompted-language', language); } catch {} }
}
// The supplied GIF is a half-turn. Display still frames only when the visitor moves.
const paperView = $('#paper-view');
const paperImage = $('#paper-frame');
const paperRange = $('#paper-range');
const paperFrames = new Map();
const decodedPaperFrames = new Map();
const PAPER_LAST_FRAME = 44;
let paperPaintRequest = 0;
let paperFrameIndex = 0, paperPointer = null, paperDragStart = null;
function frameSource(index) { return `assets/paper-frames-white-12fps/frame-${String(index).padStart(3,'0')}.webp`; }
function loadPaperFrame(index) {
  if (!paperFrames.has(index)) {
    const promise = new Promise((resolve,reject) => {
      const image = new Image();
      image.onload = async () => {
        try { await image.decode(); } catch { /* Loaded image remains a valid fallback. */ }
        decodedPaperFrames.set(index,image);
        resolve(image);
      };
      image.onerror = reject;
      image.src = frameSource(index);
    });
    paperFrames.set(index,promise);
    promise.catch(() => paperFrames.delete(index));
  }
  return paperFrames.get(index);
}
function updatePaperLabels() {
  const value = Number(paperRange.value);
  paperRange.setAttribute('aria-valuetext', value === 100 ? t('paperFront') : value === 0 ? t('paperBack') : `${value}% ${t('paperFront')}`);
  paperImage.alt = t(paperFrameIndex === 0 ? 'paperFrontAlt' : paperFrameIndex === PAPER_LAST_FRAME ? 'paperBackAlt' : 'paperTurningAlt');
}
function turnPaper(value) {
  const position = Math.max(0,Math.min(100,Math.round(Number(value))));
  paperRange.value = String(position);
  paperFrameIndex = Math.round((100-position)*PAPER_LAST_FRAME/100);
  updatePaperLabels();
  if (decodedPaperFrames.has(paperFrameIndex)) schedulePaperPaint();
  else loadPaperFrame(paperFrameIndex).then(schedulePaperPaint).catch(() => {});
}
function schedulePaperPaint() {
  if (paperPaintRequest) return;
  paperPaintRequest = requestAnimationFrame(() => {
    paperPaintRequest = 0;
    const image = decodedPaperFrames.get(paperFrameIndex);
    // Retain the current picture until the newest requested frame is decoded.
    if (image && paperImage.src !== image.src) paperImage.src = image.src;
  });
}
paperRange.addEventListener('input',() => turnPaper(paperRange.value));
paperRange.addEventListener('keydown',event => {
  const step = event.shiftKey ? 10 : 2;
  const changes = {ArrowLeft:-step,ArrowDown:-step,ArrowRight:step,ArrowUp:step,PageDown:-10,PageUp:10};
  if (event.key in changes || event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    turnPaper(event.key === 'Home' ? 0 : event.key === 'End' ? 100 : Number(paperRange.value)+changes[event.key]);
  }
});
$('#paper-back').addEventListener('click',() => turnPaper(0));
$('#paper-front').addEventListener('click',() => turnPaper(100));
paperView.addEventListener('pointerdown',event => {
  if (event.button !== 0 || paperPointer !== null) return;
  paperPointer = event.pointerId;
  paperDragStart = {x:event.clientX,value:Number(paperRange.value),width:Math.min(paperView.clientWidth*.6,window.innerWidth*.8)};
  paperView.setPointerCapture(event.pointerId);
  paperView.classList.add('is-dragging');
  paperRange.focus({preventScroll:true});
});
paperView.addEventListener('pointermove',event => {
  if (event.pointerId === paperPointer) turnPaper(paperDragStart.value+(event.clientX-paperDragStart.x)/paperDragStart.width*100);
});
function releasePaper(event) {
  if (event.pointerId !== paperPointer) return;
  if (paperView.hasPointerCapture(event.pointerId)) paperView.releasePointerCapture(event.pointerId);
  paperPointer = null;
  paperDragStart = null;
  paperView.classList.remove('is-dragging');
}
paperView.addEventListener('pointerup',releasePaper);
paperView.addEventListener('pointercancel',releasePaper);
paperView.addEventListener('lostpointercapture',releasePaper);
// Cache the small stills with four concurrent requests, without starting playback.
window.addEventListener('load',() => {
  const pending = [PAPER_LAST_FRAME,...Array.from({length:PAPER_LAST_FRAME},(_,index) => index)];
  async function preload() {
    while (pending.length) { try { await loadPaperFrame(pending.shift()); } catch {} }
  }
  for (let worker=0;worker<4;worker++) preload();
},{once:true});
function updatePromptExpansionLabel() {
  const button=$('.prompt-expand');
  button.textContent=t(button.getAttribute('aria-expanded')==='true'?'collapsePrompt':'readPrompt');
}
$('.prompt-expand').addEventListener('click',()=>{
  const expanded=$('.prompt-expand').getAttribute('aria-expanded')!=='true';
  $('.prompt-expand').setAttribute('aria-expanded',String(expanded));
  $('#visible-prompt').classList.toggle('is-expanded',expanded);
  updatePromptExpansionLabel();
});
document.querySelectorAll('.principle-toggle').forEach(button=>button.addEventListener('click',()=>{
  const expanded=button.getAttribute('aria-expanded')!=='true';
  button.setAttribute('aria-expanded',String(expanded));
  document.getElementById(button.getAttribute('aria-controls')).hidden=!expanded;
  button.querySelector('.expand-mark').textContent=expanded?'−':'+';
}));

document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
  });
});
function promptText() { return Promise.resolve(window.IKEA_PROMPTS[language]); }
document.querySelectorAll('.copy').forEach(button => button.addEventListener('click', async () => {
  try {
    const prompt = await promptText();
    try { await navigator.clipboard.writeText(prompt); notify(t('copied')); }
    catch {
      $('#prompt-text').value = prompt;
      $('#prompt-dialog').showModal();
      $('#prompt-text').focus(); $('#prompt-text').select();
    }
  } catch { notify(t('copyFailed')); }
}));

// Keep the physical photographs in place in both languages. Only the curtain moves.
const curtain = $('#curtain');
const range = $('#curtain-range');
let activePointer = null;
function updateCurtain(value = range.value) {
  const percent = Math.max(0, Math.min(100, Number(value)));
  range.value = String(Math.round(percent * 10) / 10);
  curtain.style.setProperty('--reveal', `${range.value}%`);
  const before = Number(range.value);
  range.setAttribute('aria-valuetext', language === 'ar'
    ? `${before}% قبل، ${Math.round((100-before)*10)/10}% بعد`
    : `${before}% before, ${Math.round((100-before)*10)/10}% after`);
}
range.addEventListener('input', () => updateCurtain());
function positionCurtain(event) {
  const rect = curtain.getBoundingClientRect();
  updateCurtain((event.clientX - rect.left) / rect.width * 100);
}
curtain.addEventListener('pointerdown', event => {
  if (event.button !== 0 || activePointer !== null) return;
  activePointer = event.pointerId;
  curtain.setPointerCapture(activePointer);
  range.focus({preventScroll:true});
  positionCurtain(event);
  event.preventDefault();
});
curtain.addEventListener('pointermove', event => { if (event.pointerId === activePointer) positionCurtain(event); });
function releaseCurtain(event) {
  if (event.pointerId !== activePointer) return;
  if (curtain.hasPointerCapture(activePointer)) curtain.releasePointerCapture(activePointer);
  activePointer = null;
}
curtain.addEventListener('pointerup', releaseCurtain);
curtain.addEventListener('pointercancel', releaseCurtain);
range.addEventListener('keydown', event => {
  const increment = event.shiftKey ? 10 : 1;
  const changes = {ArrowLeft:-increment,ArrowDown:-increment,ArrowRight:increment,ArrowUp:increment,PageDown:-10,PageUp:10};
  if (event.key in changes || event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    updateCurtain(event.key === 'Home' ? 0 : event.key === 'End' ? 100 : Number(range.value) + changes[event.key]);
  }
});

let step = 0;
const stepCount = document.querySelectorAll('.step').length;
function renderStep() {
  $('#guide-image').src = `assets/step-${step+1}-illustration.webp`;
  $('#guide-image').alt = t(`step${step+1}`);
  $('#guide-caption').textContent = t(`step${step+1}`);
  $('#step-count').textContent = `${step+1} / ${stepCount}`;
  $('#previous').disabled = step === 0;
  $('#next').disabled = step === stepCount - 1;
}
function openGuide(index) { step = index; renderStep(); $('#guide').showModal(); }
// Stream the supplied video in its original quality through the native controls.
const tutorialPlayer = $('#tutorial-video');
const tutorialSource = tutorialPlayer.dataset.videoSrc
  ? new URL(tutorialPlayer.dataset.videoSrc, document.baseURI).href : '';
let tutorialStarted = false;
let tutorialHls = null;
function showTutorialError() { $('#tutorial-error').hidden = false; }
function startTutorial() {
  if (tutorialStarted || !tutorialSource) return;
  tutorialStarted = true;
  $('#tutorial-error').hidden = true;
  if (tutorialSource.endsWith('.m3u8')) {
    if (window.Hls && Hls.isSupported()) {
      let recoveredMediaError = false;
      tutorialHls = new Hls({maxBufferLength:12,maxMaxBufferLength:18,backBufferLength:12});
      tutorialHls.on(Hls.Events.ERROR,(_event,data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMediaError) {
          recoveredMediaError = true;
          tutorialHls.recoverMediaError();
        } else showTutorialError();
      });
      tutorialHls.loadSource(tutorialSource);
      tutorialHls.attachMedia(tutorialPlayer);
    } else if (tutorialPlayer.canPlayType('application/vnd.apple.mpegurl')) {
      tutorialPlayer.src = tutorialSource;
    } else showTutorialError();
  } else tutorialPlayer.src = tutorialSource;
}
if (tutorialSource) {
  tutorialPlayer.addEventListener('error',showTutorialError);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { startTutorial(); observer.disconnect(); }
    },{rootMargin:'300px'});
    observer.observe(tutorialPlayer);
  } else startTutorial();
  tutorialPlayer.addEventListener('pointerdown',startTutorial,{once:true});
  tutorialPlayer.addEventListener('focus',startTutorial,{once:true});
  $('#tutorial-retry').addEventListener('click',() => {
    if (tutorialHls) { tutorialHls.destroy(); tutorialHls = null; }
    tutorialPlayer.removeAttribute('src');
    tutorialPlayer.load();
    tutorialStarted = false;
    startTutorial();
  });
} else {
  tutorialPlayer.hidden = true;
  $('#tutorial-pending').hidden = false;
}
document.querySelectorAll('.step').forEach(button => button.addEventListener('click', () => openGuide(Number(button.dataset.step))));
$('#previous').addEventListener('click', () => { step = Math.max(0,step-1); renderStep(); });
$('#next').addEventListener('click', () => { step = Math.min(stepCount-1,step+1); renderStep(); });
$('#settings').addEventListener('click', () => $('#privacy').showModal());

function renderRooms() {
  document.querySelectorAll('.slot').forEach((slot,index) => {
    const caption = t(`galleryAlt${index+1}`);
    slot.setAttribute('aria-label',caption);
    const image = slot.querySelector('img') || new Image();
    image.src = `assets/gallery-${index+1}.webp?v=14`;
    image.alt = caption;
    if (!image.parentNode) slot.append(image);
  });
}
const contactForm = $('#contact-form');
const photoInput = $('#contact-photo');
const MAX_PHOTO_BYTES = 5000000;
let photoReady = false, photoGeneration = 0, photoPreviewURL = null, photoErrorKey = '';
function showPhotoError(key = '') {
  photoErrorKey = key;
  $('#contact-file-error').textContent = key ? t(key) : '';
  photoInput.setAttribute('aria-invalid',String(Boolean(key)));
}
function updateContactLanguage() {
  $('#contact-subject').value = t('contactSubject');
  $('#contact-language').value = language;
  const next = new URL(window.location.pathname,window.location.origin);
  next.searchParams.set('submission','received');
  next.searchParams.set('lang',language);
  next.hash = 'gallery-heading';
  $('#contact-next').value = next.href;
  $('#contact-url').value = new URL(window.location.pathname,window.location.origin).href;
  if (photoErrorKey) showPhotoError(photoErrorKey);
}
$('#add-yours').addEventListener('click', () => {
  $('#contact-fields').hidden = false;
  $('#contact-thanks').hidden = true;
  $('#gallery-contact').setAttribute('aria-labelledby','contact-heading');
  $('#gallery-contact').showModal();
});
$('#choose-photo').addEventListener('click',() => photoInput.click());
photoInput.addEventListener('change', async () => {
  const generation = ++photoGeneration;
  photoReady = false;
  showPhotoError();
  $('#contact-preview').hidden = true;
  if (photoPreviewURL) { URL.revokeObjectURL(photoPreviewURL); photoPreviewURL = null; }
  const file = photoInput.files[0];
  $('#contact-file-name').textContent = file ? file.name : t('noPhoto');
  if (file) $('#contact-file-name').removeAttribute('data-i18n');
  else $('#contact-file-name').dataset.i18n = 'noPhoto';
  if (!file) return;
  if (file.size > MAX_PHOTO_BYTES) { showPhotoError('photoSizeError'); return; }
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { showPhotoError('photoTypeError'); return; }
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
    if (generation !== photoGeneration) return;
    photoPreviewURL = URL.createObjectURL(file);
    $('#contact-preview').src = photoPreviewURL;
    $('#contact-preview').hidden = false;
    photoReady = true;
  } catch { if (generation === photoGeneration) showPhotoError('photoDecodeError'); }
});
for (const field of [$('#contact-first'),$('#contact-last'),$('#contact-email')]) {
  field.addEventListener('input',() => field.setCustomValidity(''));
}
contactForm.addEventListener('submit',event => {
  for (const field of [$('#contact-first'),$('#contact-last'),$('#contact-email')]) {
    field.value = field.value.trim();
    field.setCustomValidity(field.value ? '' : t('fieldRequired'));
    if (!field.reportValidity()) { event.preventDefault(); return; }
  }
  const file = photoInput.files[0];
  if (!file || !photoReady || file.size > MAX_PHOTO_BYTES) {
    event.preventDefault();
    showPhotoError(photoErrorKey || (file && file.size > MAX_PHOTO_BYTES ? 'photoSizeError' : 'photoRequired'));
    $('#choose-photo').focus();
    return;
  }
  // Native multipart POST is required for FormSubmit photo attachments.
  // FormSubmit redirects here only after accepting the submission.
  $('#contact-submit').disabled = true;
  $('#contact-submit').textContent = t('sendingDesign');
});
window.addEventListener('pageshow',() => {
  $('#contact-submit').disabled = false;
  $('#contact-submit').textContent = t('sendDesign');
});
$('#contact-done').addEventListener('click',() => $('#gallery-contact').close());
$('#clear').addEventListener('click', () => {
  try {
    localStorage.removeItem('prompted-language');
    localStorage.removeItem('prompted-rooms');
    $('#privacy').close();
    notify(t('cleared'));
  } catch { notify(t('clearError')); }
});
document.querySelectorAll('.language-toggle').forEach(button => button.addEventListener('click', () => setLanguage(language === 'en' ? 'ar' : 'en')));
setLanguage(language,false);

if (new URLSearchParams(window.location.search).get('submission') === 'received') {
  $('#contact-fields').hidden = true;
  $('#contact-thanks').hidden = false;
  $('#gallery-contact').setAttribute('aria-labelledby','contact-thanks-heading');
  $('#gallery-contact').showModal();
  const clean = new URL(window.location.href);
  clean.searchParams.delete('submission');
  window.history.replaceState(null,'',clean);
}
