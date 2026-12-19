import React, { useState, useEffect, useMemo } from 'react';
import IndicInput from './IndicInput.jsx';
import {
  getGeoStates,
  getGeoDistricts,
  getGeoCities,
  getGeoTaluks,
  formatFullAddress,
  setCachedGeoLocations,
  subscribeGeoLocations
} from '../utils/geoLocations.js';
import { api } from '../services/api.js';
import { MapPin, Building, Globe, Navigation } from 'lucide-react';

/**
 * Reusable CascadingLocationSelector Component
 * Cascading hierarchy: State -> District -> City -> Taluk (Dropdowns)
 * Area: Free-text manual text input field with Indic typing support.
 */
export default function CascadingLocationSelector({
  state = 'Tamil Nadu',
  district = 'Chennai',
  city = 'Chennai',
  taluk = 'Mambalam',
  area = '',
  doorNo = '',
  pincode = '',
  onChange,
  disabled = false,
  compact = false
}) {
  const [selectedState, setSelectedState] = useState(state || 'Tamil Nadu');
  const [selectedDistrict, setSelectedDistrict] = useState(district || 'Chennai');
  const [selectedCity, setSelectedCity] = useState(city || 'Chennai');
  const [selectedTaluk, setSelectedTaluk] = useState(taluk || 'Mambalam');
  const [areaText, setAreaText] = useState(area || '');
  const [doorNoText, setDoorNoText] = useState(doorNo || '');
  const [pincodeText, setPincodeText] = useState(pincode || '');
  const [geoVersion, setGeoVersion] = useState(0);

  useEffect(() => {
    const unsub = subscribeGeoLocations(() => setGeoVersion((v) => v + 1));
    let active = true;
    api.getGeoLocations()
      .then((res) => {
        if (active && res && Array.isArray(res.states)) {
          setCachedGeoLocations(res);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Sync internal state when parent props change
  useEffect(() => {
    if (state && state !== selectedState) setSelectedState(state);
    if (district && district !== selectedDistrict) setSelectedDistrict(district);
    if (city && city !== selectedCity) setSelectedCity(city);
    if (taluk && taluk !== selectedTaluk) setSelectedTaluk(taluk);
    if (area !== undefined && area !== areaText) setAreaText(area || '');
    if (doorNo !== undefined && doorNo !== doorNoText) setDoorNoText(doorNo || '');
    if (pincode !== undefined && pincode !== pincodeText) setPincodeText(pincode || '');
  }, [state, district, city, taluk, area, doorNo, pincode]);

  const allStates = useMemo(() => getGeoStates(), [geoVersion]);
  
  const filteredDistricts = useMemo(() => {
    return getGeoDistricts(selectedState);
  }, [selectedState, geoVersion]);

  const filteredCities = useMemo(() => {
    return getGeoCities(selectedDistrict, selectedState);
  }, [selectedDistrict, selectedState, geoVersion]);

  const filteredTaluks = useMemo(() => {
    return getGeoTaluks(selectedCity, selectedDistrict);
  }, [selectedCity, selectedDistrict, geoVersion]);

  const emitChange = (updates) => {
    const next = {
      state: selectedState,
      district: selectedDistrict,
      city: selectedCity,
      taluk: selectedTaluk,
      area: areaText,
      doorNo: doorNoText,
      pincode: pincodeText,
      ...updates
    };

    const full_address = formatFullAddress({
      area: [next.doorNo, next.area].filter(Boolean).join(', '),
      taluk: next.taluk,
      city: next.city,
      district: next.district,
      state: next.state,
      pincode: next.pincode
    });

    if (typeof onChange === 'function') {
      onChange({
        ...next,
        full_address
      });
    }
  };

  const handleStateChange = (nextState) => {
    setSelectedState(nextState);
    const districts = getGeoDistricts(nextState);
    const defaultDist = districts[0]?.name || '';
    setSelectedDistrict(defaultDist);
    
    const cities = getGeoCities(defaultDist, nextState);
    const defaultCity = cities[0]?.name || '';
    setSelectedCity(defaultCity);

    const taluks = getGeoTaluks(defaultCity, defaultDist);
    const defaultTaluk = taluks[0]?.name || '';
    setSelectedTaluk(defaultTaluk);

    emitChange({
      state: nextState,
      district: defaultDist,
      city: defaultCity,
      taluk: defaultTaluk
    });
  };

  const handleDistrictChange = (nextDistrict) => {
    setSelectedDistrict(nextDistrict);
    const cities = getGeoCities(nextDistrict, selectedState);
    const defaultCity = cities[0]?.name || '';
    setSelectedCity(defaultCity);

    const taluks = getGeoTaluks(defaultCity, nextDistrict);
    const defaultTaluk = taluks[0]?.name || '';
    setSelectedTaluk(defaultTaluk);

    emitChange({
      district: nextDistrict,
      city: defaultCity,
      taluk: defaultTaluk
    });
  };

  const handleCityChange = (nextCity) => {
    setSelectedCity(nextCity);
    const taluks = getGeoTaluks(nextCity, selectedDistrict);
    const defaultTaluk = taluks[0]?.name || '';
    setSelectedTaluk(defaultTaluk);

    emitChange({
      city: nextCity,
      taluk: defaultTaluk
    });
  };

  const handleTalukChange = (nextTaluk) => {
    setSelectedTaluk(nextTaluk);
    emitChange({
      taluk: nextTaluk
    });
  };

  const handleAreaChange = (val) => {
    setAreaText(val);
    emitChange({
      area: val
    });
  };

  return (
    <div className="space-y-3 rounded-2xl bg-slate-50/80 border border-slate-200/90 p-4 text-xs font-sans">
      <div className="flex items-center justify-between pb-1 border-b border-slate-200/60">
        <span className="font-extrabold text-[#0B1B3B] flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
          <MapPin className="w-3.5 h-3.5 text-amber-600" />
          <span>Address &amp; Geographical Hierarchy</span>
        </span>
        <span className="text-[10px] text-slate-500 font-semibold">
          Cascading: State → District → City → Taluk + Area
        </span>
      </div>

      {/* 4 Cascading Dropdowns */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {/* 1. STATE */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            State <span className="text-red-500">*</span>
          </label>
          <select
            value={selectedState}
            disabled={disabled}
            onChange={(e) => handleStateChange(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold focus:border-amber-500 focus:outline-none cursor-pointer"
          >
            {allStates.map((st) => (
              <option key={st.id} value={st.name}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        {/* 2. DISTRICT */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            District <span className="text-red-500">*</span>
          </label>
          <select
            value={selectedDistrict}
            disabled={disabled}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold focus:border-amber-500 focus:outline-none cursor-pointer"
          >
            {filteredDistricts.length === 0 ? (
              <option value="">No districts</option>
            ) : (
              filteredDistricts.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))
            )}
          </select>
        </div>

        {/* 3. CITY */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            City <span className="text-red-500">*</span>
          </label>
          <select
            value={selectedCity}
            disabled={disabled}
            onChange={(e) => handleCityChange(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold focus:border-amber-500 focus:outline-none cursor-pointer"
          >
            {filteredCities.length === 0 ? (
              <option value="">No cities</option>
            ) : (
              filteredCities.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))
            )}
          </select>
        </div>

        {/* 4. TALUK */}
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            Taluk <span className="text-red-500">*</span>
          </label>
          <select
            value={selectedTaluk}
            disabled={disabled}
            onChange={(e) => handleTalukChange(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold focus:border-amber-500 focus:outline-none cursor-pointer"
          >
            {filteredTaluks.length === 0 ? (
              <option value="">No taluks</option>
            ) : (
              filteredTaluks.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Free-text Manual Area + Street / Door No */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block font-bold text-slate-700 mb-1">
            Area (Free-Text Manual Input) <span className="text-red-500">*</span>
          </label>
          <IndicInput
            value={areaText}
            disabled={disabled}
            onChange={(e) => handleAreaChange(e.target.value)}
            placeholder="Type exact area / locality (e.g. Bazaar Road, T. Nagar / பஜார் ரோடு)"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
            required
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            Door No / Building
          </label>
          <input
            type="text"
            value={doorNoText}
            disabled={disabled}
            onChange={(e) => {
              setDoorNoText(e.target.value);
              emitChange({ doorNo: e.target.value });
            }}
            placeholder="e.g. No. 45/2"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none font-mono"
          />
        </div>
      </div>
    </div>
  );
}
