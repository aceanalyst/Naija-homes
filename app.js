// NaijaHomes — app logic
// Uses Supabase (table: houses) when config.js has a URL + anon key.
// Otherwise falls back to a local demo mode using localStorage.
(function () {
  "use strict";

  var config = window.NAIJAHOMES_CONFIG || {};
  var WHATSAPP = config.whatsappNumber || "2347069329725";
  var DEMO_KEY = "naijahomes_houses_demo_v1";

  var supabaseClient = null;
  if (config.supabaseUrl && config.supabaseAnonKey && window.supabase) {
    supabaseClient = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
  }
  var isDemo = !supabaseClient;

  // ---------- State ----------
  var allHouses = []; // every house we are allowed to see in this mode
  var currentDetail = null;

  // ---------- Helpers ----------
  function $(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatPrice(price) {
    var n = Number(price);
    if (!isFinite(n) || n <= 0) return "Price on request";
    return "₦" + n.toLocaleString("en-NG");
  }

  function locationText(house) {
    var parts = [];
    if (house.area) parts.push(house.area);
    if (house.city) parts.push(house.city);
    if (house.state) parts.push(house.state);
    return parts.join(", ");
  }

  function typeLabel(type) {
    var labels = {
      "duplex": "Duplex",
      "bungalow": "Bungalow",
      "terrace": "Terrace",
      "detached": "Detached",
      "semi-detached": "Semi-detached",
      "maisonette": "Maisonette"
    };
    return labels[type] || (type ? type : "");
  }

  function specsList(house) {
    var specs = [];
    if (house.beds) specs.push(house.beds + " Beds");
    if (house.baths) specs.push(house.baths + " Baths");
    if (house.toilets) specs.push(house.toilets + " Toilets");
    if (house.land_sqm) specs.push(house.land_sqm + " sqm land");
    var t = typeLabel(house.house_type);
    if (t) specs.push(t);
    return specs;
  }

  function whatsappLink(house) {
    var text;
    if (house) {
      text = "Hello NaijaHomes, I am interested in this house: " +
        (house.title || "House for sale") + " — " + formatPrice(house.price) +
        (locationText(house) ? " — " + locationText(house) : "") +
        ". Is it still available?";
    } else {
      text = "Hello NaijaHomes, I am looking for a house to buy in Nigeria.";
    }
    return "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(text);
  }

  // ---------- Data: demo mode (localStorage) ----------
  function demoLoad() {
    try {
      var raw = localStorage.getItem(DEMO_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function demoSave(houses) {
    localStorage.setItem(DEMO_KEY, JSON.stringify(houses));
  }

  function demoInsert(house) {
    var houses = demoLoad();
    house.id = "demo-" + Date.now() + "-" + Math.floor(Math.random() * 100000);
    house.created_at = new Date().toISOString();
    houses.unshift(house);
    demoSave(houses);
    return house;
  }

  function demoUpdate(id, changes) {
    var houses = demoLoad();
    houses = houses.map(function (h) {
      return h.id === id ? Object.assign({}, h, changes) : h;
    });
    demoSave(houses);
  }

  function demoDelete(id) {
    demoSave(demoLoad().filter(function (h) { return h.id !== id; }));
  }

  // ---------- Data: load houses ----------
  function loadHouses() {
    if (isDemo) {
      allHouses = demoLoad();
      renderAll();
      return Promise.resolve();
    }
    // Supabase mode: public visitors can only read approved houses (RLS).
    // The Manage view therefore shows approved houses here; pending houses
    // are handled in the Supabase dashboard until admin login is added.
    return supabaseClient
      .from("houses")
      .select("*")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .then(function (res) {
        if (res.error) {
          console.error(res.error);
          allHouses = [];
        } else {
          allHouses = res.data || [];
        }
        renderAll();
      });
  }

  function submitHouse(house) {
    if (isDemo) {
      demoInsert(house);
      allHouses = demoLoad();
      return Promise.resolve();
    }
    return supabaseClient.from("houses").insert([house]).then(function (res) {
      if (res.error) throw res.error;
    });
  }

  // ---------- Navigation ----------
  function showView(name) {
    ["browse", "detail", "sell", "manage"].forEach(function (v) {
      $("view-" + v).hidden = v !== name;
    });
    document.querySelectorAll(".nav-btn").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-nav") === name);
    });
    document.body.classList.toggle("has-sticky-bar", name === "detail");
    if (name !== "detail") $("detail-whatsapp-bar").hidden = true;
    window.scrollTo(0, 0);
    if (name === "manage") renderManage();
    if (name === "browse") renderBrowse();
  }

  document.querySelectorAll("[data-nav]").forEach(function (el) {
    el.addEventListener("click", function (e) {
      e.preventDefault();
      showView(el.getAttribute("data-nav"));
    });
  });

  // ---------- Browse ----------
  function approvedHouses() {
    return allHouses.filter(function (h) { return h.status === "approved"; });
  }

  function populateCityFilter() {
    var select = $("filter-city");
    var current = select.value;
    var cities = [];
    approvedHouses().forEach(function (h) {
      if (h.city && cities.indexOf(h.city) === -1) cities.push(h.city);
    });
    cities.sort();
    select.innerHTML = '<option value="">All cities</option>' + cities.map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + "</option>";
    }).join("");
    if (cities.indexOf(current) !== -1) select.value = current;
  }

  function filteredHouses() {
    var search = $("filter-search").value.trim().toLowerCase();
    var city = $("filter-city").value;
    var type = $("filter-type").value;
    var maxPrice = parseFloat($("filter-max-price").value);
    var minBeds = parseInt($("filter-min-beds").value, 10);

    return approvedHouses().filter(function (h) {
      if (city && h.city !== city) return false;
      if (type && h.house_type !== type) return false;
      if (!isNaN(maxPrice) && Number(h.price) > maxPrice) return false;
      if (!isNaN(minBeds) && Number(h.beds || 0) < minBeds) return false;
      if (search) {
        var hay = ((h.area || "") + " " + (h.city || "") + " " + (h.state || "") + " " + (h.title || "")).toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });
  }

  function renderBrowse() {
    populateCityFilter();
    var houses = filteredHouses();
    var total = approvedHouses().length;
    var grid = $("houses-grid");

    $("browse-empty").hidden = total !== 0;
    $("browse-noresults").hidden = !(total > 0 && houses.length === 0);
    $("browse-count").textContent = total === 0 ? "" :
      houses.length + (houses.length === 1 ? " house" : " houses") + " for sale";

    grid.innerHTML = houses.map(function (h) {
      var photo = (h.photos && h.photos[0]) ? h.photos[0] : "";
      var specs = specsList(h).map(function (s) {
        return '<span class="spec">' + esc(s) + "</span>";
      }).join("");
      return '<button type="button" class="card" data-detail="' + esc(h.id) + '">' +
        (photo ? '<img src="' + esc(photo) + '" alt="' + esc(h.title || "House for sale") + '" loading="lazy">' : "") +
        '<span class="card-body">' +
        '<p class="card-price">' + esc(formatPrice(h.price)) + "</p>" +
        '<p class="card-title">' + esc(h.title || "House for sale") + "</p>" +
        '<p class="card-loc">' + esc(locationText(h)) + "</p>" +
        '<span class="card-specs">' + specs + "</span>" +
        "</span></button>";
    }).join("");

    grid.querySelectorAll("[data-detail]").forEach(function (card) {
      card.addEventListener("click", function () {
        openDetail(card.getAttribute("data-detail"));
      });
    });
  }

  ["filter-search", "filter-city", "filter-type", "filter-max-price", "filter-min-beds"].forEach(function (id) {
    $(id).addEventListener("input", renderBrowse);
    $(id).addEventListener("change", renderBrowse);
  });
  $("hero-search-btn").addEventListener("click", function () {
    document.getElementById("browse-count").scrollIntoView({ behavior: "smooth" });
    renderBrowse();
  });
  $("filters-toggle").addEventListener("click", function () {
    var f = $("filters");
    var open = f.hasAttribute("hidden");
    if (open) { f.removeAttribute("hidden"); } else { f.setAttribute("hidden", ""); }
    this.textContent = open ? "Filters ▴" : "Filters ▾";
    this.setAttribute("aria-expanded", open ? "true" : "false");
  });
  $("filters-clear").addEventListener("click", function () {
    $("filter-search").value = "";
    $("filter-city").value = "";
    $("filter-type").value = "";
    $("filter-max-price").value = "";
    $("filter-min-beds").value = "";
    renderBrowse();
  });

  // ---------- Detail ----------
  function openDetail(id) {
    var house = allHouses.filter(function (h) { return String(h.id) === String(id); })[0];
    if (!house) return;
    currentDetail = house;

    var photos = (house.photos || []).filter(Boolean);
    var mainPhoto = photos[0] || "";
    var thumbs = photos.length > 1 ? '<div class="gallery-thumbs">' + photos.map(function (p, i) {
      return '<img src="' + esc(p) + '" alt="House photo ' + (i + 1) + '" data-thumb="' + esc(p) + '"' + (i === 0 ? ' class="is-active"' : "") + ">";
    }).join("") + "</div>" : "";

    var docs = [];
    if (house.doc_c_of_o) docs.push("C of O");
    if (house.doc_deed) docs.push("Deed of Assignment");
    if (house.doc_survey) docs.push("Survey Plan");
    if (house.doc_building_plan) docs.push("Building Plan");
    var docsHtml = docs.length ? '<div class="detail-section"><h2>Documents</h2><ul class="doc-list">' +
      docs.map(function (d) { return "<li>" + esc(d) + "</li>"; }).join("") + "</ul></div>" : "";

    var features = String(house.features || "").split(/[\n,]/).map(function (f) { return f.trim(); }).filter(Boolean);
    var featuresHtml = features.length ? '<div class="detail-section"><h2>Features</h2><ul class="feature-list">' +
      features.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul></div>" : "";

    var descHtml = house.description ? '<div class="detail-section"><h2>About this house</h2><p>' +
      esc(house.description).replace(/\n/g, "<br>") + "</p></div>" : "";

    var specs = specsList(house).map(function (s) {
      return '<span class="spec">' + esc(s) + "</span>";
    }).join("");

    var galleryHtml = "";
    if (mainPhoto) {
      galleryHtml = '<div class="gallery-wrap" id="gallery-wrap">' +
        '<img id="gallery-main" class="gallery-main" src="' + esc(mainPhoto) + '" alt="' + esc(house.title || "House for sale") + '" draggable="false">' +
        (photos.length > 1 ?
          '<button type="button" class="gallery-nav gallery-prev" id="gallery-prev" aria-label="Previous photo">&#8249;</button>' +
          '<button type="button" class="gallery-nav gallery-next" id="gallery-next" aria-label="Next photo">&#8250;</button>' +
          '<span class="gallery-counter" id="gallery-counter">1 / ' + photos.length + "</span>" : "") +
        "</div>";
    }

    $("detail-content").innerHTML =
      galleryHtml +
      thumbs +
      '<p class="detail-price">' + esc(formatPrice(house.price)) + "</p>" +
      '<h1 class="detail-title">' + esc(house.title || "House for sale") + "</h1>" +
      '<p class="card-loc">' + esc(locationText(house)) + "</p>" +
      '<div class="detail-specs">' + specs + "</div>" +
      featuresHtml + docsHtml + descHtml;

    var main = $("gallery-main");
    var counter = $("gallery-counter");
    var thumbEls = $("detail-content").querySelectorAll("[data-thumb]");
    var current = 0;

    function showPhoto(index) {
      if (!photos.length) return;
      current = (index + photos.length) % photos.length;
      if (main) main.src = photos[current];
      thumbEls.forEach(function (t, i) {
        t.classList.toggle("is-active", i === current);
        if (i === current && t.scrollIntoView) t.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
      if (counter) counter.textContent = (current + 1) + " / " + photos.length;
    }

    thumbEls.forEach(function (thumb, i) {
      thumb.addEventListener("click", function () { showPhoto(i); });
    });

    var prevBtn = $("gallery-prev");
    var nextBtn = $("gallery-next");
    if (prevBtn) prevBtn.addEventListener("click", function () { showPhoto(current - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { showPhoto(current + 1); });

    var wrap = $("gallery-wrap");
    if (wrap && photos.length > 1) {
      var touchX = null;
      var touchY = null;
      wrap.addEventListener("touchstart", function (e) {
        if (e.touches.length === 1) {
          touchX = e.touches[0].clientX;
          touchY = e.touches[0].clientY;
        }
      }, { passive: true });
      wrap.addEventListener("touchend", function (e) {
        if (touchX === null || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - touchX;
        var dy = e.changedTouches[0].clientY - touchY;
        touchX = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
          showPhoto(dx < 0 ? current + 1 : current - 1);
        }
      });
    }

    $("detail-whatsapp-link").href = whatsappLink(house);
    $("detail-whatsapp-bar").hidden = false;
    showView("detail");
  }

  // ---------- Sell form ----------
  function numOrNull(value) {
    var n = parseFloat(value);
    return isNaN(n) ? null : n;
  }
  function intOrNull(value) {
    var n = parseInt(value, 10);
    return isNaN(n) ? null : n;
  }

  $("sell-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var form = e.target;
    var data = new FormData(form);
    var errorBox = $("sell-error");
    errorBox.hidden = true;

    var photos = String(data.get("photos") || "").split("\n").map(function (p) { return p.trim(); }).filter(Boolean);
    if (photos.length < 1) {
      errorBox.textContent = "Please add at least 1 photo URL.";
      errorBox.hidden = false;
      return;
    }

    var house = {
      status: "pending",
      title: String(data.get("title") || "").trim(),
      price: numOrNull(data.get("price")),
      city: String(data.get("city") || "").trim(),
      state: String(data.get("state") || "").trim(),
      area: String(data.get("area") || "").trim(),
      beds: intOrNull(data.get("beds")),
      baths: intOrNull(data.get("baths")),
      toilets: intOrNull(data.get("toilets")),
      land_sqm: numOrNull(data.get("land_sqm")),
      house_type: String(data.get("house_type") || ""),
      doc_c_of_o: !!data.get("doc_c_of_o"),
      doc_deed: !!data.get("doc_deed"),
      doc_survey: !!data.get("doc_survey"),
      doc_building_plan: !!data.get("doc_building_plan"),
      features: String(data.get("features") || "").trim(),
      description: String(data.get("description") || "").trim(),
      photos: photos,
      seller_name: String(data.get("seller_name") || "").trim(),
      seller_phone: String(data.get("seller_phone") || "").trim()
    };

    submitHouse(house).then(function () {
      form.reset();
      form.hidden = true;
      $("sell-success").hidden = false;
      if (isDemo) renderAll();
    }).catch(function (err) {
      console.error(err);
      errorBox.textContent = "Sorry, the submission failed. Please check your connection and try again, or use the green Chat button below to send us the house details.";
      errorBox.hidden = false;
    });
  });

  // When returning to Sell, make sure the form is visible again.
  document.querySelectorAll('[data-nav="sell"]').forEach(function (el) {
    el.addEventListener("click", function () {
      $("sell-form").hidden = false;
      $("sell-success").hidden = true;
    });
  });

  // ---------- Manage ----------
  function manageCard(house, actionsHtml) {
    var photo = (house.photos && house.photos[0]) ? house.photos[0] : "";
    return '<div class="manage-card">' +
      (photo ? '<img src="' + esc(photo) + '" alt="">' : "") +
      "<div>" +
      "<h3>" + esc(house.title || "House for sale") + "</h3>" +
      "<p>" + esc(formatPrice(house.price)) + " — " + esc(locationText(house)) + "</p>" +
      (house.seller_name ? "<p>Seller: " + esc(house.seller_name) + (house.seller_phone ? " · " + esc(house.seller_phone) : "") + "</p>" : "") +
      '<div class="manage-actions">' + actionsHtml + "</div>" +
      "</div></div>";
  }

  function renderManage() {
    if (!isDemo) {
      // Supabase mode: pending houses are not readable with the public key,
      // so the queue is managed in the Supabase dashboard for now.
      $("pending-list").innerHTML = "";
      $("pending-empty").hidden = false;
      $("pending-empty").textContent = "With Supabase connected, pending houses are approved in the Supabase dashboard (Table Editor → houses).";
      $("pending-count").textContent = "";
      var live = approvedHouses();
      $("live-list").innerHTML = live.map(function (h) {
        return manageCard(h, '<span class="muted">Manage this listing in the Supabase dashboard.</span>');
      }).join("");
      $("live-empty").hidden = live.length !== 0;
      return;
    }

    var pending = allHouses.filter(function (h) { return h.status === "pending"; });
    var live = approvedHouses();

    $("pending-count").textContent = pending.length ? String(pending.length) : "";
    $("pending-list").innerHTML = pending.map(function (h) {
      return manageCard(h,
        '<button type="button" class="btn btn-primary btn-small" data-action="approve" data-id="' + esc(h.id) + '">Approve</button>' +
        '<button type="button" class="btn btn-light btn-small" data-action="reject" data-id="' + esc(h.id) + '">Reject</button>' +
        '<button type="button" class="btn btn-danger btn-small" data-action="delete" data-id="' + esc(h.id) + '">Delete</button>');
    }).join("");
    $("pending-empty").hidden = pending.length !== 0;

    $("live-list").innerHTML = live.map(function (h) {
      return manageCard(h,
        '<button type="button" class="btn btn-light btn-small" data-action="sold" data-id="' + esc(h.id) + '">Mark Sold</button>' +
        '<button type="button" class="btn btn-danger btn-small" data-action="delete" data-id="' + esc(h.id) + '">Delete</button>');
    }).join("");
    $("live-empty").hidden = live.length !== 0;

    $("view-manage").querySelectorAll("[data-action]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-id");
        var action = btn.getAttribute("data-action");
        if (action === "approve") demoUpdate(id, { status: "approved" });
        if (action === "reject") demoUpdate(id, { status: "rejected" });
        if (action === "sold") demoUpdate(id, { status: "sold" });
        if (action === "delete") demoDelete(id);
        allHouses = demoLoad();
        renderAll();
        renderManage();
      });
    });
  }

  // ---------- Init ----------
  function renderAll() {
    renderBrowse();
  }

  if (isDemo) {
    $("demo-notice").hidden = false;
  }
  loadHouses();
})();
