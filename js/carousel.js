// Photo carousel + uploaded photos (no dependencies).
//
// - <div class="carousel" data-property="casa-bella">: loads that house's photos
//   uploaded in the dashboard. If there are none (or the server can't be reached),
//   it keeps the <img> already in the page.
// - <img data-cover="casa-bella">: replaced by the house's first uploaded photo.
// - Nav arrows/dots hide automatically when there's only one photo; swipe works on phones.
(function () {
  "use strict";

  function setup(carousel) {
    var track = carousel.querySelector(".carousel-track");
    var slides = Array.prototype.slice.call(track.children);
    var dotsWrap = carousel.querySelector(".carousel-dots");
    var prevBtn = carousel.querySelector(".carousel-prev");
    var nextBtn = carousel.querySelector(".carousel-next");
    var index = 0;
    var many = slides.length > 1;

    if (dotsWrap) { dotsWrap.innerHTML = ""; dotsWrap.style.display = many ? "" : "none"; }
    if (prevBtn) prevBtn.style.display = many ? "" : "none";
    if (nextBtn) nextBtn.style.display = many ? "" : "none";
    track.style.transform = "translateX(0)";
    if (!many) return;

    var dots = slides.map(function (_, i) {
      var b = document.createElement("button");
      b.setAttribute("aria-label", "Photo " + (i + 1));
      b.addEventListener("click", function () { goTo(i); });
      dotsWrap.appendChild(b);
      return b;
    });

    function goTo(i) {
      index = (i + slides.length) % slides.length;
      track.style.transform = "translateX(-" + index * 100 + "%)";
      dots.forEach(function (d, j) { d.classList.toggle("active", j === index); });
    }

    if (!carousel._wired) {
      carousel._wired = true;
      if (prevBtn) prevBtn.addEventListener("click", function () { carousel._goTo(carousel._index() - 1); });
      if (nextBtn) nextBtn.addEventListener("click", function () { carousel._goTo(carousel._index() + 1); });
      var startX = null;
      track.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
      track.addEventListener("touchend", function (e) {
        if (startX === null) return;
        var dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) > 40) carousel._goTo(carousel._index() + (dx < 0 ? 1 : -1));
        startX = null;
      });
    }
    carousel._goTo = goTo;
    carousel._index = function () { return index; };
    goTo(0);
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll(".carousel").forEach(function (carousel) {
      setup(carousel);
      var property = carousel.getAttribute("data-property");
      if (!property) return;
      fetch("/api/photos?property=" + encodeURIComponent(property))
        .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
        .then(function (data) {
          if (!data.photos || !data.photos.length) return;
          var track = carousel.querySelector(".carousel-track");
          var first = track.querySelector("img");
          var alt = first ? first.getAttribute("alt") : "";
          track.innerHTML = "";
          data.photos.forEach(function (p, i) {
            var img = document.createElement("img");
            img.src = p.url;
            img.alt = alt + (data.photos.length > 1 ? " (" + (i + 1) + "/" + data.photos.length + ")" : "");
            if (i > 0) img.loading = "lazy";
            track.appendChild(img);
          });
          setup(carousel);
        })
        .catch(function () { /* keep the built-in image */ });
    });

    var covers = document.querySelectorAll("img[data-cover]");
    if (covers.length) {
      fetch("/api/photos")
        .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
        .then(function (data) {
          covers.forEach(function (img) {
            var url = data.covers && data.covers[img.getAttribute("data-cover")];
            if (url) img.src = url;
          });
        })
        .catch(function () {});
    }
  });
})();
