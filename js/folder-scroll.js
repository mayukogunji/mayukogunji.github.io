(() => {
  "use strict";


  const stage = document.querySelector(".folder-stage");
  const aboutSection = document.getElementById("about");
  const workSection = document.getElementById("work");
  const gallerySection = document.getElementById("gallery");
  const contactSection = document.getElementById("contact");
  const folders = [...document.querySelectorAll(".folder[data-folder]")];

  if (!stage || !aboutSection || !workSection || !gallerySection || !contactSection || folders.length !== 3) {
    console.warn("Folder scroll: stage, sections, or three folder elements are missing.");
    return;
  }

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const lerp = (start, end, progress) => start + (end - start) * progress;
  const easeInOut = (value) => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };

  /*
   * closed: TOP / CONTACTでの収納位置
   * open:   GALLERYでの展開位置
   * order:  開く順番（0=ブルー、1=ゼブラ、2=グリーン）
   * transformは親の.folderに適用するため、内容もまとめて傾く。
   */
  const folderSettings = {
    blue: {
      order: 0,
      closed: { x: -82.5, y: -0.6, rotation: -2.8 },
      open:   { x:   -3, y: -0.6, rotation:  2.8 },
      mobile: { closedX: -105, openX: 9 }
    },
    zebra: {
      order: 1,
      closed: { x: -87, y:  0.4, rotation:  2.7 },
      open:   { x:   -6, y:  0.4, rotation:  -2 },
      mobile: { closedX: -110, openX: 4 }
    },
    green: {
      order: 2,
      closed: { x: -90.5, y:  1.1, rotation: -2.2 },
      open:   { x:  -10.7, y:  1.1, rotation: 1.1 },
      mobile: { closedX: -113, openX: -2 }
    }
  };

  // 3段階を重ねずに進める。スクロールを戻すと完全に逆順で閉じる。
  const phaseStep = 1 / 3;
  const phaseLength = 0.01; // 3%ずつ短い間をあけ、同時に動いて見えないようにする

  let frameRequested = false;
  let clickedFolder = null;
  let lastScrollY = window.scrollY;
  let lastViewportWidth = window.innerWidth;

  function documentTop(element) {
    return element.getBoundingClientRect().top + window.scrollY;
  }


function anchorTop(element) {
  const rootStyle = window.getComputedStyle(
    document.documentElement
  );

  const elementStyle = window.getComputedStyle(element);

  const scrollPadding =
    parseFloat(rootStyle.scrollPaddingTop) || 0;

  const scrollMargin =
    parseFloat(elementStyle.scrollMarginTop) || 0;

  return documentTop(element) - scrollPadding - scrollMargin;
}





function getMasterProgress() {
  const viewportHeight = window.innerHeight;

  const aboutTop = anchorTop(aboutSection);
  const workTop = anchorTop(workSection);
  const galleryTop = anchorTop(gallerySection);
  const contactTop = anchorTop(contactSection);

  const scrollY = window.scrollY;

  // TOP → ABOUT：ブルーを開く
  if (scrollY < aboutTop) {
    const progress = clamp(
      scrollY / Math.max(1, aboutTop)
    );

    return {
      progress: phaseLength * easeInOut(progress),
      isClosing: false
    };
  }

  // ABOUT → WORK：ゼブラまで開く
  if (scrollY < workTop) {
    const progress = clamp(
      (scrollY - aboutTop) /
      Math.max(1, workTop - aboutTop)
    );

    return {
      progress: lerp(
        phaseLength,
        phaseStep + phaseLength,
        easeInOut(progress)
      ),
      isClosing: false
    };
  }

  // WORK → GALLERY：グリーンも開く
  if (scrollY < galleryTop) {
    const progress = clamp(
      (scrollY - workTop) /
      Math.max(1, galleryTop - workTop)
    );

    return {
      progress: lerp(
        phaseStep + phaseLength,
        1,
        easeInOut(progress)
      ),
      isClosing: false
    };
  }

  // CONTACTより手前で収納を開始
  const closeEnd = Math.max(
    galleryTop,
    contactTop - viewportHeight * 0.25
  );

  const closeDuration = Math.min(
    viewportHeight * 0.9,
    Math.max(1, closeEnd - galleryTop)
  );

  const closeStart = closeEnd - closeDuration;

  // GALLERY：全フォルダー展開
  if (scrollY <= closeStart) {
    return {
      progress: 1,
      isClosing: false
    };
  }

  // CONTACTに向かって3枚同時に閉じる
  if (scrollY < closeEnd) {
    const progress = clamp(
      (scrollY - closeStart) /
      Math.max(1, closeEnd - closeStart)
    );

    return {
      progress: 1 - easeInOut(progress),
      isClosing: true
    };
  }

  // CONTACT：すべて収納済み
  return {
    progress: 0,
    isClosing: true
  };
}



function setFolderState(folder, masterProgress, isMobile, isClosing) {
  const key = folder.dataset.folder;
  const settings = folderSettings[key];
  if (!settings) return;

  let localProgress;

if (isClosing) {
  localProgress = masterProgress;
} else {
  const phaseStart = settings.order * phaseStep;
  const phaseEnd = phaseStart + phaseLength;

  const localRaw = clamp(
    (masterProgress - phaseStart) /
    (phaseEnd - phaseStart)
  );

  localProgress = easeInOut(localRaw);
}

// クリックされたフォルダーはスクロール位置に関係なく完全に開く
if (clickedFolder === folder) {
  localProgress = 1;
}

  const closedX = isMobile
    ? settings.mobile.closedX
    : settings.closed.x;

  const openX = isMobile
    ? settings.mobile.openX
    : settings.open.x;

  const x = lerp(closedX, openX, localProgress);
  const y = lerp(settings.closed.y, settings.open.y, localProgress);
  const rotation = lerp(
    settings.closed.rotation,
    settings.open.rotation,
    localProgress
  );

  folder.style.setProperty("--x", `${x}vw`);
  folder.style.setProperty("--y", `${y}vh`);
  folder.style.setProperty("--rotation", `${rotation}deg`);

  folder.dataset.motion = localProgress >= 0.999
    ? "open"
    : localProgress <= 0.001
      ? "closed"
      : "moving";
}


function render() {
  const state = getMasterProgress();
  const masterProgress = state.progress;
  const isClosing = state.isClosing;

  const isMobile = window.matchMedia(
    "(max-width: 760px)"
  ).matches;

  folders.forEach((folder) => {
    setFolderState(
      folder,
      masterProgress,
      isMobile,
      isClosing
    );
  });

  stage.dataset.state = masterProgress >= 0.999
    ? "open"
    : masterProgress <= 0.001
      ? "closed"
      : "moving";

  frameRequested = false;
}


  function requestRender() {
    if (frameRequested) return;
    frameRequested = true;
    window.requestAnimationFrame(render);
  }

// フォルダーをクリックしたとき
folders.forEach((folder) => {
  folder.addEventListener("click", (event) => {

    if (event.target.closest("a, button")) return;

    clickedFolder = clickedFolder === folder ? null : folder;

    folders.forEach((item) => {
      item.classList.toggle("is-clicked", item === clickedFolder);
    });

    requestRender();
  });
});


  // ナビからのアンカー移動もスクロール進捗に反映する。
  // htmlのscroll-padding-topを使い、ナビ画像の下に各セクションを合わせる。
  document.querySelectorAll('.global-nav a[href^="#"]').forEach((link) => {
    link.addEventListener("click", () => {
      // ネイティブのアンカー移動・URLハッシュ更新をそのまま利用。
      // スムーススクロール開始直後にも状態を再計算する。
      requestAnimationFrame(requestRender);
      window.setTimeout(requestRender, 80);
    });
  });

window.addEventListener("scroll", () => {

  // フォルダーのクリック状態を解除
  if (clickedFolder) {
    clickedFolder = null;

    folders.forEach((folder) => {
      folder.classList.remove("is-clicked");
    });
  }

  // 現在のスクロール位置
  const currentScrollY = window.scrollY;

  // CONTACTが画面の上から45%の位置まで来たか
  const contactReached =
    contactSection.getBoundingClientRect().top <= window.innerHeight * 0.45;

  const headerElements = document.querySelectorAll(
    ".header-ornament, .site-header"
  );

  if (!contactReached) {
    // CONTACTより上なら表示
    headerElements.forEach((element) => {
      element.classList.remove("is-hidden");
    });

  } else if (currentScrollY > lastScrollY) {
    // 下スクロールなら隠す
    headerElements.forEach((element) => {
      element.classList.add("is-hidden");
    });

  } else if (currentScrollY < lastScrollY) {
    // 上スクロールなら表示
    headerElements.forEach((element) => {
      element.classList.remove("is-hidden");
    });
  }

  lastScrollY = currentScrollY;

  requestRender();

}, { passive: true });

window.addEventListener("resize", () => {
    if (lastViewportWidth !== window.innerWidth) {
      lastViewportWidth = window.innerWidth;
    }
    requestRender();
  });
  window.addEventListener("load", requestRender);
  window.addEventListener("pageshow", requestRender);
  window.addEventListener("hashchange", requestRender);

  // ブラウザの復元スクロール・フォント読み込み後の座標ずれにも対応。
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(requestRender);
  }

  requestRender();
})();
