"use client";
/**
 * Carte de Genève (Leaflet). Fond de carte CARTO / OpenStreetMap ;
 * si les tuiles ne chargent pas, on dessine la carte embarquée (lac, rues, rails du tram).
 */
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type * as LT from "leaflet";
import osm from "@/lib/friyday/data/osm.json";
import { lineColor, stripGe } from "@/lib/friyday/trip";
import type { TripResult } from "@/lib/friyday/types";

function decodePoly(str: string): [number, number][] {
  let i = 0;
  let lat = 0;
  let lng = 0;
  const out: [number, number][] = [];
  while (i < str.length) {
    let b: number;
    let s = 0;
    let r = 0;
    do {
      b = str.charCodeAt(i++) - 63;
      r |= (b & 31) << s;
      s += 5;
    } while (b >= 32);
    lat += r & 1 ? ~(r >> 1) : r >> 1;
    s = 0;
    r = 0;
    do {
      b = str.charCodeAt(i++) - 63;
      r |= (b & 31) << s;
      s += 5;
    } while (b >= 32);
    lng += r & 1 ? ~(r >> 1) : r >> 1;
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}
const cssVar = (v: string, d: string) => (typeof window !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue(v).trim() || d : d);

export function GenevaMap({ home, homeSet, trip }: { home: { lat: number; lon: number }; homeSet: boolean; trip: TripResult | null }) {
  const el = useRef<HTMLDivElement>(null);
  const L = useRef<typeof LT | null>(null);
  const map = useRef<LT.Map | null>(null);
  const tripLayer = useRef<LT.LayerGroup | null>(null);
  const homeMk = useRef<LT.Marker | null>(null);
  const ready = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let cancelled = false;
    ready.current = (async () => {
      const Lf = (await import("leaflet")).default;
      if (cancelled || !el.current || map.current) return;
      L.current = Lf;
      const m = Lf.map(el.current, { zoomControl: true, minZoom: 11, maxZoom: 18, maxBounds: [[46.1, 5.95], [46.35, 6.33]] }).setView([home.lat, home.lon], 14);
      m.attributionControl.setPrefix(false);
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const tiles = Lf.tileLayer(`https://{s}.basemaps.cartocdn.com/${dark ? "dark_all" : "voyager"}/{z}/{x}/{y}{r}.png`, {
        subdomains: "abcd",
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · © <a href="https://carto.com/attributions">CARTO</a>',
      }).addTo(m);
      let errors = 0;
      let fallback = false;
      tiles.on("tileerror", () => {
        if (fallback || ++errors < 4) return;
        fallback = true;
        m.removeLayer(tiles);
        drawEmbedded(Lf, m);
      });
      tripLayer.current = Lf.layerGroup().addTo(m);
      map.current = m;
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Domicile.
  useEffect(() => {
    void ready.current?.then(() => {
      const Lf = L.current;
      const m = map.current;
      if (!Lf || !m) return;
      homeMk.current?.remove();
      homeMk.current = Lf.marker([home.lat, home.lon], {
        title: "Chez toi",
        icon: Lf.divIcon({ className: "", html: '<div class="pin" style="background:#111"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }),
      })
        .addTo(m)
        .bindTooltip(homeSet ? "Chez toi" : "Eaux-Vives (adresse pas encore saisie)");
      if (!trip) m.setView([home.lat, home.lon], m.getZoom());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home.lat, home.lon, homeSet]);

  // Trajet.
  useEffect(() => {
    void ready.current?.then(() => {
      const Lf = L.current;
      const m = map.current;
      const g = tripLayer.current;
      if (!Lf || !m || !g) return;
      g.clearLayers();
      if (!trip || trip.status !== "ok") return;
      const pts: [number, number][] = [];
      const steps = trip.steps ?? [];
      steps.forEach((s, i) => {
        if (s.path.length < 2) return;
        if (s.walk) {
          Lf.polyline(s.path, { color: cssVar("--ink", "#111"), weight: 3, dashArray: "2 8", lineCap: "round" }).addTo(g);
        } else {
          const col = lineColor(s.category, s.line);
          Lf.polyline(s.path, { color: "#fff", weight: 9 }).addTo(g);
          Lf.polyline(s.path, { color: col, weight: 5 }).addTo(g);
          Lf.circleMarker(s.path[0], { radius: 6, color: col, weight: 3, fillColor: "#fff", fillOpacity: 1 }).addTo(g).bindTooltip(stripGe(s.from));
          Lf.circleMarker(s.path[s.path.length - 1], { radius: 6, color: col, weight: 3, fillColor: "#fff", fillOpacity: 1 }).addTo(g).bindTooltip(stripGe(s.to));
        }
        pts.push(...s.path);
        if (i === steps.length - 1) {
          const dst = s.path[s.path.length - 1];
          Lf.marker(dst, { icon: Lf.divIcon({ className: "", html: '<div class="pin" style="background:var(--acc)"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }) }).addTo(g);
        }
      });
      if (pts.length) m.fitBounds(Lf.latLngBounds(pts).pad(0.25), { maxZoom: 16 });
    });
  }, [trip]);

  return <div id="map" ref={el} role="region" aria-label="Carte de Genève" />;
}

function drawEmbedded(Lf: typeof LT, m: LT.Map) {
  const O = osm as { gva: { m: string[]; s: string[]; tram: string[]; riv: string[] }; lake: string };
  const water = cssVar("--water", "#B9D6E8");
  const road = cssVar("--road", "#FFFFFF");
  Lf.polygon(decodePoly(O.lake), { stroke: false, fillColor: water, fillOpacity: 1, interactive: false }).addTo(m);
  O.gva.riv.forEach((p) => Lf.polyline(decodePoly(p), { color: water, weight: 9, interactive: false }).addTo(m));
  O.gva.s.forEach((p) => Lf.polyline(decodePoly(p), { color: road, weight: 3, interactive: false }).addTo(m));
  O.gva.m.forEach((p) => Lf.polyline(decodePoly(p), { color: road, weight: 6, interactive: false }).addTo(m));
  O.gva.tram.forEach((p) => Lf.polyline(decodePoly(p), { color: "#9C968E", weight: 1.5, dashArray: "1 4", interactive: false }).addTo(m));
  m.attributionControl.addAttribution('© contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
}
