<!DOCTYPE html>
<html lang="uz">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=1.0, user-scalable=no"
    />
    <meta name="theme-color" content="#000000" />
    <meta name="color-scheme" content="dark" />
    <title>Connect Mobile — Tanishtiruv</title>
    <link rel="icon" href="data:;base64,iVBORw0KGgo=" />
    <!-- Yo'llar absolyut (/target/...): sahifa ham "connectuz.uz/" da, ham
         "connectuz.uz/target/" da ochiladi — nisbiy yo'l birinchisida
         "connectuz.uz/css/..." ga aylanib, fayllar topilmay qolardi. -->
    <link rel="preload" as="image" href="/target/assets/images/hero-bag.webp" />
    <link rel="stylesheet" href="/target/css/style.css?v=<?= filemtime(__DIR__ . '/css/style.css') ?>" />
<!-- Meta Pixel Code -->
<script>
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '2296680241068936');
fbq('track', 'PageView');
</script>
<noscript><img height="1" width="1" style="display:none"
src="https://www.facebook.com/tr?id=2296680241068936&ev=PageView&noscript=1"
/></noscript>
<!-- End Meta Pixel Code -->
  </head>
  <body>
    <!--
      .ob-frame — qurilma viewport'i.
      Telefonda: butun ekran (100vw × 100dvh).
      Desktopda: 430×932 maket o'lchami, oyna balandligiga moslab
      scale qilinadi (nisbatlar 100% saqlanadi).
      Ichkaridagi barcha o'lchamlar cqw/cqh (container units) da hisoblanadi.
    -->
    <div class="ob-frame">
      <!-- ══════════ Onboarding — 1-slayd ══════════ -->
      <div class="onboarding" id="onboarding">
        <!-- Qorong'i fon + tepadan tushuvchi ko'k yorug'lik -->
        <div class="onboarding-bg"></div>

        <!-- Slaydlar treki -->
        <div class="ob-track" id="obTrack">
          <div class="ob-slides" id="obSlides">
            <!-- Slayd 1: Ilova tanitish -->
            <section class="ob-slide no-scrollbar">
              <div class="ob-inner">
                <img
                  src="/target/assets/images/hero-bag.webp"
                  alt=""
                  draggable="false"
                  class="ob-hero-bag"
                />

                <h1 class="ob-brand">
                  <span class="text-white">Connect</span><br />
                  <span class="text-accent">Mobile</span>
                </h1>

                <p class="ob-lead">
                  O'zingizga kerakli original mahsulotlarni tanlang va bir necha
                  soniyada buyurtma bering.
                </p>
              </div>
            </section>
          </div>
        </div>

        <!-- Pastki boshqaruv -->
        <div class="ob-controls">
          <!-- Tugma — <button>. Manzil data-href da: uni o'zgartirish uchun
               JS faylga tegish shart emas.
               Tashqi o'ram (.ob-cta-wrap) animatsiyani olib yuradi, shunda
               tugmaning bosilgandagi :active effekti buzilmaydi. -->
          <div class="ob-cta-wrap">
            <button
  type="button"
  class="ripple-button ob-cta"
  id="obNext"
  data-href="https://connectmobile.uz/app/"
  onclick="fbq('track', 'InitiateCheckout')"
>
  <span class="ripple-button__label">
    Xaridni Boshlash
    <svg
      class="ob-cta-arrow"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h13" />
      <path d="M12 6l6 6-6 6" />
    </svg>
  </span>
</button>
          </div>
        </div>
      </div>
    </div>

    <script src="/target/js/main.js?v=<?= filemtime(__DIR__ . '/js/main.js') ?>"></script>
  </body>
</html>
