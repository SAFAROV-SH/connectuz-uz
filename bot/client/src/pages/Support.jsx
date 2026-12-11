/* ══════════════════════════════════════════════════════════════
   Qo'llab-quvvatlash chati.

   DIQQAT: bu hozircha KO'RGAZMA. Xabarlar hech qayerga
   yuborilmaydi va saqlanmaydi — javoblar tayyor ro'yxatdan
   tasodifiy tanlanadi. PHP versiyasida ham shunday edi; haqiqiy
   operator chatiga ulanganda shu joy almashtiriladi.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from 'react';

const REPLIES = [
  'Rahmat! Xabaringizni qabul qildik. Tez orada javob beramiz.',
  "Tushunarli! Mutaxassisimiz siz bilan bog'lanadi.",
  "Buyurtmangiz bo'yicha ma'lumot olish uchun buyurtma raqamini yuboring.",
  'Savolingiz uchun rahmat! 1-2 daqiqada javob beramiz.',
  "Muammoingizni ko'rib chiqmoqdamiz. Biroz kuting...",
  'Sizga yordam berishdan mamnunmiz! Boshqa savolingiz bormi?',
];

const WELCOME = {
  id: 0, dir: 'in', type: 'text',
  text: "👋 Salom! Connect Mobile qo'llab-quvvatlash xizmatiga xush kelibsiz.\n\n"
    + 'Sizga qanday yordam bera olamiz? Xabar, rasm yoki audio xabar yuboring.',
  time: 'Hozir',
};

function now() {
  return new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
}

export default function Support() {
  const [msgs, setMsgs]     = useState([WELCOME]);
  const [text, setText]     = useState('');
  const [typing, setTyping] = useState(false);
  const [viewer, setViewer] = useState(null);      // ochilgan rasm
  const [pending, setPending] = useState(null);    // yuborishga tayyor fayl

  const [recording, setRecording] = useState(false);
  const recorder = useRef(null);
  const chunks   = useRef([]);
  const startedAt = useRef(0);

  const area = useRef(null);
  const nextId = useRef(1);
  const fileInput = useRef(null);

  // Har yangi xabardan keyin pastga tushamiz
  useEffect(() => {
    area.current?.scrollTo({ top: area.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, typing]);

  // Sahifadan chiqishda obyekt manzillari bo'shatilsin
  useEffect(() => () => {
    for (const m of msgs) if (m.url) URL.revokeObjectURL(m.url);
  }, [msgs]);

  function push(msg) {
    setMsgs((prev) => [...prev, { id: nextId.current++, time: now(), ...msg }]);
  }

  function pickImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPending({ kind: 'img', file, url: URL.createObjectURL(file) });
  }

  function clearPending() {
    if (pending?.url) URL.revokeObjectURL(pending.url);
    setPending(null);
    if (fileInput.current) fileInput.current.value = '';
  }

  async function toggleRecord() {
    if (recording) {
      recorder.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      startedAt.current = Date.now();

      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks.current, { type: 'audio/webm' });
        const dur = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
        setPending({ kind: 'audio', url: URL.createObjectURL(blob), dur });
        stream.getTracks().forEach((t) => t.stop());
      };

      rec.start();
      recorder.current = rec;
      setRecording(true);
    } catch {
      alert('Mikrofon ruxsati kerak');
    }
  }

  function send() {
    const t = text.trim();
    if (!t && !pending) return;

    if (pending?.kind === 'img')   push({ dir: 'out', type: 'img', url: pending.url });
    if (pending?.kind === 'audio') push({ dir: 'out', type: 'audio', url: pending.url, dur: pending.dur });
    if (t) push({ dir: 'out', type: 'text', text: t });

    setText('');
    // Fayl xabarga o'tdi — manzilni bo'shatmaymiz, faqat kutishni tozalaymiz
    setPending(null);
    if (fileInput.current) fileInput.current.value = '';

    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      push({ dir: 'in', type: 'text', text: REPLIES[Math.floor(Math.random() * REPLIES.length)] });
    }, 1500 + Math.random() * 1000);
  }

  return (
    <div className="chat-page">
      <header className="chat-topbar">
        <TopBarBack />
        <div className="topbar-info">
          <p className="name">Connect Mobile Yordam</p>
          <p className="status"><span className="online-dot" />Onlayn — 24/7</p>
        </div>
        <div className="topbar-avatar">CM</div>
      </header>

      <div className="chat-area" ref={area}>
        <div className="chat-date"><span>Bugun</span></div>

        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.dir}`}>
            {m.type === 'text' && (
              <>
                <div className="msg-bubble" style={{ whiteSpace: 'pre-line' }}>{m.text}</div>
                <span className="msg-time">
                  {m.time}
                  {m.dir === 'out' && <i className="fa-solid fa-check-double" style={{ fontSize: 10, opacity: .7 }} />}
                </span>
              </>
            )}
            {m.type === 'img' && (
              <>
                <div className="msg-bubble" style={{ padding: 4 }}>
                  <div className="msg-img" onClick={() => setViewer(m.url)}>
                    <img src={m.url} alt="Rasm" />
                  </div>
                </div>
                <span className="msg-time">{m.time}</span>
              </>
            )}
            {m.type === 'audio' && (
              <>
                <AudioBubble url={m.url} dur={m.dur} />
                <span className="msg-time">{m.time}</span>
              </>
            )}
          </div>
        ))}

        {typing && (
          <div className="typing-indicator">
            <div className="typing-bubble">
              <div className="typing-dot" /><div className="typing-dot" /><div className="typing-dot" />
            </div>
          </div>
        )}
      </div>

      <div className="input-area">
        {pending && (
          <div className="input-preview">
            {pending.kind === 'img'
              ? <img className="preview-thumb" src={pending.url} alt="" />
              : (
                <div className="preview-audio">
                  <i className="fa-solid fa-microphone" />
                  <span>Audio xabar — {pending.dur} sek</span>
                </div>
              )}
            <button className="preview-close" onClick={clearPending}><i className="fa-solid fa-xmark" /></button>
          </div>
        )}

        <div className="input-row">
          <div className="attach-btns">
            <label className="attach-btn" title="Rasm yuborish">
              <i className="fa-solid fa-image" />
              <input ref={fileInput} type="file" accept="image/*" style={{ display: 'none' }} onChange={pickImage} />
            </label>
            <button className={`attach-btn${recording ? ' recording' : ''}`} title="Audio xabar" onClick={toggleRecord}>
              <i className={`fa-solid fa-${recording ? 'stop' : 'microphone'}`} />
            </button>
          </div>

          <textarea className="msg-input" placeholder="Xabar yozing..." rows={1} value={text}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 100)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
            }} />

          <button className="send-btn" onClick={send}><i className="fa-solid fa-paper-plane" /></button>
        </div>
      </div>

      {viewer && (
        <div className="img-viewer" onClick={() => setViewer(null)}>
          <button className="img-viewer-close"><i className="fa-solid fa-xmark" /></button>
          <img src={viewer} alt="" />
        </div>
      )}
    </div>
  );
}

/** Chat sarlavhasidagi orqaga tugmasi — TopBar ning o'zi bu yerga to'g'ri kelmaydi */
function TopBarBack() {
  return (
    <a className="back-btn" href="/bot/profil" onClick={(e) => {
      e.preventDefault();
      if (window.history.length > 1) window.history.back();
      else window.location.href = '/bot/profil';
    }}>
      <i className="fa-solid fa-chevron-left" />
    </a>
  );
}

/** Audio xabar: to'lqin chizmasi bezak, uzunligi tasodifiy */
function AudioBubble({ url, dur }) {
  const [playing, setPlaying] = useState(false);
  const audio = useRef(null);

  // To'lqin har chizishda o'zgarmasin
  const bars = useRef(Array.from({ length: 20 }, () => Math.floor(Math.random() * 18 + 4)));

  function toggle() {
    if (!audio.current) {
      audio.current = new Audio(url);
      audio.current.onended = () => setPlaying(false);
    }
    if (playing) { audio.current.pause(); setPlaying(false); }
    else { audio.current.play(); setPlaying(true); }
  }

  return (
    <div className="msg-audio">
      <button className="audio-play-btn" onClick={toggle}>
        <i className={`fa-solid fa-${playing ? 'pause' : 'play'}`} />
      </button>
      <div className="audio-wave">
        {bars.current.map((h, i) => <div key={i} className="audio-bar" style={{ height: h }} />)}
      </div>
      <span className="audio-dur">{dur}s</span>
    </div>
  );
}
