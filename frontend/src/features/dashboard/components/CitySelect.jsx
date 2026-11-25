import { Select } from 'antd';
import { useState } from 'react';
import { isValidCityName, normalizeCity, sameCity } from '../../../shared/cities.js';
import { SlotDot } from '../../../shared/SlotDot.jsx';

// TRACKED_CITIES vive solo en el backend; aquí basta una lista corta de sugerencias.
const CITY_SUGGESTIONS = ['Bogota', 'Medellin', 'Cali', 'Cartagena', 'Barranquilla', 'Bucaramanga'];

/**
 * Texto en minúsculas y sin tildes, para que "medellín" encuentre "Medellin" al filtrar.
 * @param {string} value
 */
function foldForSearch(value) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/**
 * Selector de una ciudad con búsqueda y texto libre: lo escrito se ofrece como opción si es válido.
 * La ciudad elegida en el otro selector aparece deshabilitada.
 * @param {{
 *   id: string,
 *   slot: import('../../../shared/types.js').Slot,
 *   value: string,
 *   otherCity: string,
 *   onChange: (city: string) => void,
 * }} props
 */
export function CitySelect({ id, slot, value, otherCity, onChange }) {
  const [search, setSearch] = useState('');
  const typed = search.trim();

  const suggestions = [value, ...CITY_SUGGESTIONS].filter(
    (city, index, list) => list.findIndex((other) => sameCity(other, city)) === index,
  );
  const offersTyped =
    typed && isValidCityName(typed) && !suggestions.some((city) => sameCity(city, typed));
  const cities = offersTyped ? [normalizeCity(typed), ...suggestions] : suggestions;

  return (
    <Select
      id={id}
      size="large"
      showSearch
      prefix={<SlotDot slot={slot} />}
      value={value}
      searchValue={search}
      onSearch={setSearch}
      onChange={(city) => {
        setSearch('');
        onChange(city);
      }}
      options={cities.map((city) => ({
        value: city,
        label: city,
        disabled: sameCity(city, otherCity),
      }))}
      filterOption={(input, option) => foldForSearch(option.value).includes(foldForSearch(input))}
      notFoundContent={
        typed && !isValidCityName(typed)
          ? 'Usa solo letras, espacios, guiones, apóstrofos y puntos.'
          : null
      }
      style={{ width: '100%' }}
    />
  );
}
