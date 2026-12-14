
const center = [-6.1764797, 106.6380466];

const map = L.map("map").setView(center, 16);

// ==================================
// 1. PETA DASAR
// ==================================

L.tileLayer(
    "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=cb1_5pzc_1_061daffbcaebc5f68088afbf",
    {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        subdomains: "abcd",
        maxZoom: 20
    }
).addTo(map);

// ==================================
// 2. MEMBUAT LAYER
// ==================================

const stationLayer = L.layerGroup().addTo(map);
const angkotLayer = L.layerGroup().addTo(map);
const pickupLayer = L.layerGroup().addTo(map);
const walkLayer = L.layerGroup().addTo(map);
const routeLayer = L.layerGroup().addTo(map);

// Menyimpan jalur berdasarkan ID GeoJSON
const pedestrianRoutes = {};

// ==================================
// 3. MARKER OBSERVASI
// ==================================

fetch("data-lapangan.geojson")
    .then(response => {
        if (!response.ok) {
            throw new Error("File data-lapangan.geojson tidak ditemukan");
        }
        return response.json();
    })
    .then(data => {
        data.features.forEach(feature => {
            const p = feature.properties;
            const category = p.category;

            let targetLayer;
            let markerColor = "#64748b";

            if (category === "station") {
                targetLayer = stationLayer;
                markerColor = "#194d35";
            } else if (category === "angkot") {
                targetLayer = angkotLayer;
                markerColor = "#e58b36";
            } else if (
                category === "pickup" ||
                category === "dropoff"
            ) {
                targetLayer = pickupLayer;
                markerColor = "#3986cf";
            } else if (category === "pedestrian") {
                targetLayer = walkLayer;
                markerColor = "#4b9465";
            }

            if (!targetLayer) return;

            const marker = L.geoJSON(feature, {
    pointToLayer: function(feature, latlng) {
        const category = (feature.properties || {}).category || "default";

        const icons = {
            station: ["🚉", "station"],
            angkot: ["🚐", "angkot"],
            pickup: ["🛵", "pickup"],
            dropoff: ["🛵", "pickup"],
            pedestrian: ["🚶", "pedestrian"]
        };

        const config = icons[category] || ["📍", "default"];

        return L.marker(latlng, {
            icon: L.divIcon({
                className: "transit-marker-wrapper",
                html: `<span class="transit-marker transit-marker-${config[1]}">${config[0]}</span>`,
                iconSize: [38, 38],
                iconAnchor: [19, 19],
                popupAnchor: [0, -18]
            }),
            title: (feature.properties || {}).name || "Lokasi"
        });
    }
});

            marker.bindPopup(`
                <b>${p.name}</b><br>
                Kategori: ${p.category}<br>
                Keterangan: ${p.description || "-"}<br>
                Status: ${p.verification || "Belum diketahui"}
            `);

            marker.addTo(targetLayer);
        });

        console.log("Data observasi berhasil dimuat!");
    })
    .catch(error => {
        console.error("Gagal memuat data observasi:", error);
    });

// ==================================
// 4. JALUR PEDESTRIAN
// ==================================

function calculateLineLength(coordinates) {
    let totalDistance = 0;

    for (let i = 1; i < coordinates.length; i++) {
        const [lon1, lat1] = coordinates[i - 1];
        const [lon2, lat2] = coordinates[i];

        totalDistance += map.distance(
            [lat1, lon1],
            [lat2, lon2]
        );
    }

    return totalDistance;
}

function formatDistance(distance) {
    if (distance < 1000) {
        return Math.round(distance) + " meter";
    }

    return (distance / 1000).toFixed(2) + " km";
}

fetch("data-jalur.geojson")
    .then(response => {
        if (!response.ok) {
            throw new Error("File data-jalur.geojson tidak ditemukan");
        }
        return response.json();
    })
    .then(data => {
        data.features.forEach(feature => {
            const p = feature.properties;

            const targetLayer =
                p.category === "pedestrian"
                    ? walkLayer
                    : routeLayer;

            let distance = 0;

            if (
                feature.geometry &&
                feature.geometry.type === "LineString"
            ) {
                distance = calculateLineLength(
                    feature.geometry.coordinates
                );
            }

            const distanceText = formatDistance(distance);
            // Menampilkan jarak pada panel perpindahan moda
            if (p.id === "PED-02") {
                document.getElementById("distanceAngkot").textContent =
                    "Jarak pedestrian: " + distanceText;
            }

            if (p.id === "PED-01") {
                document.getElementById("distanceGojek").textContent =
                    "Jarak pedestrian: " + distanceText;
            }

            const line = L.geoJSON(feature, {
                style: {
                    color: p.category === "pedestrian"
                        ? "#3986cf"
                        : "#194d35",
                    weight: 5,
                    opacity: 0.95,
                    dashArray: p.category === "pedestrian" ? "1 10" : null,
                    lineCap: "round",
                },

                // Popup dipasang langsung ke layer garis
                onEachFeature: function (geojsonFeature, layer) {
                    layer.bindPopup(`
                        <b>${p.name || "Jalur Pedestrian"}</b><br>
                        ${p.description || "-"}<br>
                        <b>Panjang jalur:</b> ${distanceText}<br>
                        Sumber: ${p.source || "-"}<br>
                        Status: ${p.verification || "-"}
                    `);
                }
            });

            line.addTo(targetLayer);

            if (p.id) {
                const firstLayer = line.getLayers()[0];

                pedestrianRoutes[p.id] = {
                    layer: line,
                    popup: firstLayer,
                    distance: distance,
                    distanceText: distanceText
                };

                console.log(
                    "Jalur tersimpan:",
                    p.id,
                    "| Jarak:",
                    distanceText,
                    "| Popup:",
                    Boolean(firstLayer && firstLayer.getPopup())
                );
            }
        });

        console.log("Jalur pedestrian berhasil dimuat!");
    })
    .catch(error => {
        console.error("Gagal memuat jalur:", error);
    });



// ==================================
// 5. FUNGSI PILIH JALUR
// ==================================

function showPedestrianRoute(routeId) {
    const selectedRoute = pedestrianRoutes[routeId];

    if (!selectedRoute) {
        alert("Jalur tidak ditemukan: " + routeId);
        return;
    }

    const walkCheckbox = document.getElementById("showWalk");

    if (walkCheckbox) {
        walkCheckbox.checked = true;
    }

    if (!map.hasLayer(walkLayer)) {
        map.addLayer(walkLayer);
    }

    // Redupkan semua jalur
    Object.keys(pedestrianRoutes).forEach(function (id) {
        const route = pedestrianRoutes[id].layer;

        route.setStyle({
            color: "#64748b",
            weight: 4,
            opacity: 0.35
        });
    });

    // Sorot jalur yang dipilih
    const route = selectedRoute.layer;

    route.setStyle({
        color: "#f59e0b",
        weight: 7,
        opacity: 1
    });

    const popupLayer = selectedRoute.popup;

    if (!popupLayer || !popupLayer.getPopup()) {
        console.error("Popup belum terpasang:", routeId);
        return;
    }

    const bounds = route.getBounds();

    map.fitBounds(bounds, {
        padding: [60, 60],
        maxZoom: 18,
        animate: true
    });

    map.once("moveend", function () {
        popupLayer.openPopup();
    });

    setTimeout(function () {
        if (!map.hasLayer(popupLayer)) return;

        if (!popupLayer.isPopupOpen()) {
            popupLayer.openPopup();
        }
    }, 700);

    console.log("Jalur terpilih:", routeId);
    console.log("Jarak:", selectedRoute.distanceText);
}

// ==================================
// 6. TOMBOL PERPINDAHAN MODA
// ==================================

const btnAngkot = document.getElementById("btnAngkot");
const btnGojek = document.getElementById("btnGojek");

if (btnAngkot) {
    btnAngkot.addEventListener("click", function() {
        showPedestrianRoute("PED-02");
    });
}

if (btnGojek) {
    btnGojek.addEventListener("click", function() {
        showPedestrianRoute("PED-01");
    });
}

// ==================================
// 7. DATA OPENSTREETMAP
// ==================================

const osmLayer = L.geoJSON(null, {

    style: function(feature) {
        const p = feature.properties || {};

        if (p.highway) {
            return {
                color: "#e58b36",
                weight: 2
            };
        }

        if (p.railway) {
            return {
                color: "#8b4bb7",
                weight: 3
            };
        }

        if (p.building) {
            return {
                color: "#64748b",
                weight: 1,
                fillColor: "#cbd5e1",
                fillOpacity: 0.65
            };
        }

        if (p.landuse || p.leisure) {
            return {
                color: "#4b9465",
                weight: 1,
                fillColor: "#a8d5b5",
                fillOpacity: 0.45
            };
        }

        return {
            color: "#3388ff",
            weight: 2
        };
    },

    pointToLayer: function(feature, latlng) {
        return L.circleMarker(latlng, {
            radius: 5,
            color: "#194d35",
            fillColor: "#55a879",
            fillOpacity: 0.9
        });
    },

    onEachFeature: function(feature, layer) {
        const p = feature.properties || {};

        const nama = p.name || "Nama belum tersedia";

        const kategori =
            p.amenity ||
            p.highway ||
            p.railway ||
            p.building ||
            p.landuse ||
            p.leisure ||
            p.public_transport ||
            "Objek OpenStreetMap";

        layer.bindPopup(`
            <b>${nama}</b><br>
            Kategori: ${kategori}
        `);
    }
});

// Memuat GeoJSON OpenStreetMap
fetch("data-transit.geojson")
    .then(response => {
        if (!response.ok) {
            throw new Error("File data-transit.geojson tidak ditemukan");
        }
        return response.json();
    })
    .then(data => {
        osmLayer.addData(data);
        const osmCheckbox = document.getElementById("showOSM");
        if (osmCheckbox && osmCheckbox.checked) osmLayer.addTo(map);

        console.log("Data OpenStreetMap berhasil dimuat!");
    })
    .catch(error => {
        console.error("Gagal memuat GeoJSON:", error);
    });

// ==================================
// 8. FILTER LAYER PETA
// ==================================

function toggleLayer(checkboxId, layer) {

    const checkbox = document.getElementById(checkboxId);

    if (!checkbox) {
        console.warn("Checkbox tidak ditemukan:", checkboxId);
        return;
    }

    if (checkbox.checked) {
        if (!map.hasLayer(layer)) {
            map.addLayer(layer);
        }
    } else {
        if (map.hasLayer(layer)) {
            map.removeLayer(layer);
        }
    }

    checkbox.addEventListener("change", function() {
        if (this.checked) {
            map.addLayer(layer);
        } else {
            map.removeLayer(layer);
        }
    });
}


// ==================================
// 9. FITUR PENCARIAN LOKASI
// ==================================

const transitSearch = document.getElementById("transitSearch");
const btnSearch = document.getElementById("btnSearch");
const searchResult = document.getElementById("searchResult");

// Layer yang akan diperiksa
const searchableLayers = [
    stationLayer,
    angkotLayer,
    pickupLayer
];

function searchTransitLocation() {
    const keyword = transitSearch.value.trim().toLowerCase();

    if (!keyword) {
        searchResult.textContent = "Masukkan nama lokasi yang ingin dicari.";
        return;
    }

    let found = null;

    function checkLayer(layer, parent = null) {
        if (layer.feature && layer.feature.properties) {
            const p = layer.feature.properties;

            const searchableText = [
                p.name,
                p.category,
                p.mode,
                p.description
            ].filter(Boolean).join(" ").toLowerCase();

            if (searchableText.includes(keyword)) {
                found = {
                    layer: layer,
                    parent: parent
                };
                return;
            }
        }

        if (layer.eachLayer && !found) {
            layer.eachLayer(child => {
                checkLayer(child, layer);
            });
        }
    }

    searchableLayers.forEach(group => {
        group.eachLayer(layer => {
            if (!found) checkLayer(layer, layer);
        });
    });

    if (!found) {
        searchResult.textContent =
            "Lokasi tidak ditemukan. Coba kata kunci lain.";
        return;
    }

    const target = found.layer;
    const parent = found.parent;

    let latlng = null;

    if (target.getLatLng) {
        latlng = target.getLatLng();
    } else if (target.getBounds) {
        latlng = target.getBounds().getCenter();
    }

    if (latlng) {
        map.setView(latlng, 18);
    }

    // Buka popup jika tersedia
    if (target.getPopup && target.getPopup()) {
        target.openPopup();
    } else if (parent && parent.getPopup && parent.getPopup()) {
        parent.openPopup();
    }

        searchResult.textContent = "Lokasi ditemukan! Peta diarahkan ke lokasi.";
    }

    if (btnSearch) {
        btnSearch.addEventListener("click", searchTransitLocation);
    }

    if (transitSearch) {
        transitSearch.addEventListener("keydown", function(event) {
            if (event.key === "Enter") {
                searchTransitLocation();
            }
        });
    }


// ==================================
// 10. TRAFFIC MONITORING TOMTOM
// ==================================

    // Masukkan API Key TomTom milik lu
    const TOMTOM_API_KEY = "WzeSC3gFl18kdfqI1K1s6ptZkew0jwdb";

    // Layer lalu lintas
    const trafficLayer = L.tileLayer(
        `https://api.tomtom.com/maps/orbis/traffic/flow/raster/tile/{z}/{x}/{y}?apiVersion=2&key=${TOMTOM_API_KEY}&style=dark`,
        {
            opacity: 0.85,
            maxZoom: 22,
            attribution: '&copy; TomTom Traffic'
        }
    );

    // Hubungkan semua checkbox setelah layer dibuat
toggleLayer("showStation", stationLayer);
toggleLayer("showAngkot", angkotLayer);
toggleLayer("showPickup", pickupLayer);
toggleLayer("showWalk", walkLayer);
toggleLayer("showRoute", routeLayer);
toggleLayer("showTraffic", trafficLayer);
toggleLayer("showOSM", osmLayer);


    console.log("Traffic Monitoring siap digunakan.");


// ==================================
// 10. RESET TAMPILAN PETA
// ==================================

    const resetMapButton = document.getElementById("resetMap");

    if (resetMapButton) {
        resetMapButton.addEventListener("click", function () {

            // Kembalikan posisi dan zoom awal
            map.setView([-6.1764797, 106.6380466], 16, {
                animate: true
            });

            // Tutup semua popup
            map.closePopup();

            const layerCheckboxes = [
                ["showStation", stationLayer],
                ["showAngkot", angkotLayer],
                ["showPickup", pickupLayer],
                ["showWalk", walkLayer],
                ["showRoute", routeLayer],
                ["showOSM", osmLayer],
                ["showTraffic", trafficLayer]
            ];

            layerCheckboxes.forEach(function(item) {
                const checkbox = document.getElementById(item[0]);
                if (!checkbox) return;

                if (checkbox.checked && !map.hasLayer(item[1])) {
                    map.addLayer(item[1]);
                } else if (!checkbox.checked && map.hasLayer(item[1])) {
                    map.removeLayer(item[1]);
                }
            });

            // Kembalikan tampilan semua jalur
            Object.keys(pedestrianRoutes).forEach(function (id) {
                pedestrianRoutes[id].layer.setStyle({
                    color: "#3986cf",
                    weight: 5,
                    opacity: 0.95,
                    dashArray: "1 10",
                    lineCap: "round"
                });
            });

            console.log("Tampilan peta berhasil direset.");
        });
    }


