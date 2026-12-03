import type { MedicineMaster, Uom } from '../types/inventory.ts';

const LIQUID_MEDICINES = new Set<string>(['Livin H', 'Rice Brain Oil']);

export const MASTER_MEDICINE_NAMES: readonly string[] = [
  'Acify Try',
  'Acid Lac Supreme',
  'Actifarm',
  'Alphan Grow A&B',
  'Althrocin',
  'Apsavit Layplus',
  'Aziflox',
  'Bactosacc',
  'Benfact DFM',
  'Biovent',
  'BMD',
  'Braudvite M',
  'Braudzyme NSP',
  'Cefedrox',
  'Chlorann',
  'Choline',
  'Copper Salphate',
  'Corn Steep Liq',
  'CRD Mulin',
  'Curcumin Oil',
  'Curumo Oil',
  'D3 Forte',
  'DCP',
  'DL Amino Pro',
  'DLM',
  'Doxicure',
  'Elitox',
  'Entrosure HC Dry',
  'Estromax',
  'Formycin Gold',
  'G Pro Nature',
  'Gil Ret',
  'Gut 3 Bio',
  'Hapelay',
  'Immunos Powder',
  'Immunotech',
  'Kuraco HC Dry',
  'L Theronine',
  'Linconex',
  'Lipitex',
  'Livin H',
  'Livin HFS',
  'Lyncos 11',
  'Lysine',
  'Lysoforte',
  'Mebzole',
  'Metabo Powder',
  'Metaprim',
  'Nanocid EO',
  'NDZ Forte (BMD)',
  'Neo D',
  'Neprocare',
  'Norflex',
  'Nutrikem XLP Plus Dry',
  'Oskopro',
  'Osquinol',
  'Ova Boost',
  'Ovaboost',
  'Panbonis Premix',
  'Pottasium Chloride',
  'Power Garlic',
  'Pro B Plus',
  'Quantum Force',
  'Quinol',
  'Rapigrow',
  'Reffmulin 10%',
  'Rice Brain Oil',
  'Ronozyme Phytase',
  'Sele-H',
  'Sharkoferol',
  'Soda Salt',
  'Sulcoprim',
  'Symerzyme',
  'Terox 200',
  'Taxicure',
  'Toxol',
  'Trasic Boost',
  'Tridium',
  'Ultra Vit M',
  'Ultravite M',
  'Valosin WSG',
  'Vetmulin',
  'Vironil',
  'Xyphonine Pro',
  'Zagrovit Active D3',
  'Zegg Booster',
  'Zymeyeast 100',
] as const;

export function getMedicineUom(name: string): Uom {
  return LIQUID_MEDICINES.has(name.trim()) ? 'lit' : 'kg';
}

export const MASTER_MEDICINES: MedicineMaster[] = MASTER_MEDICINE_NAMES.map(
  (name) => ({
    name,
    uom: getMedicineUom(name),
  })
);

export interface ConfirmedSeedItem {
  name: string;
  openingStock: number;
  uom: Uom;
}

/**
 * 29 confirmed 2026-11-27 closing / 2026-11-28 opening stock balances.
 * Exact aggregate total: 2,013.24
 */
export const CONFIRMED_OPENING_STOCK_2026_11_28: readonly ConfirmedSeedItem[] = [
  { name: 'Braudvite M', openingStock: 1.1, uom: 'kg' },
  { name: 'Apsavit Layplus', openingStock: 25.6, uom: 'kg' },
  { name: 'Toxol', openingStock: 16.5, uom: 'kg' },
  { name: 'Elitox', openingStock: 3.7, uom: 'kg' },
  { name: 'DLM', openingStock: 18.5, uom: 'kg' },
  { name: 'L Theronine', openingStock: 5.1, uom: 'kg' },
  { name: 'Soda Salt', openingStock: 1032.7, uom: 'kg' },
  { name: 'Ronozyme Phytase', openingStock: 24.6, uom: 'kg' },
  { name: 'Xyphonine Pro', openingStock: 4.45, uom: 'kg' },
  { name: 'Choline', openingStock: 8.9, uom: 'kg' },
  { name: 'Lysoforte', openingStock: 4.9, uom: 'kg' },
  { name: 'Livin H', openingStock: 27.34, uom: 'lit' },
  { name: 'Sele-H', openingStock: 4.0, uom: 'kg' },
  { name: 'Alphan Grow A&B', openingStock: 16.55, uom: 'kg' },
  { name: 'Quantum Force', openingStock: 4.75, uom: 'kg' },
  { name: 'Kuraco HC Dry', openingStock: 18.9, uom: 'kg' },
  { name: 'Nanocid EO', openingStock: 4.65, uom: 'kg' },
  { name: 'Pottasium Chloride', openingStock: 22.1, uom: 'kg' },
  { name: 'Hapelay', openingStock: 22.7, uom: 'kg' },
  { name: 'Gut 3 Bio', openingStock: 20.3, uom: 'kg' },
  { name: 'Braudzyme NSP', openingStock: 2.55, uom: 'kg' },
  { name: 'Acid Lac Supreme', openingStock: 4.4, uom: 'kg' },
  { name: 'Zagrovit Active D3', openingStock: 10.0, uom: 'kg' },
  { name: 'Zymeyeast 100', openingStock: 19.0, uom: 'kg' },
  { name: 'D3 Forte', openingStock: 14.0, uom: 'kg' },
  { name: 'Nutrikem XLP Plus Dry', openingStock: 6.45, uom: 'kg' },
  { name: 'Ultravite M', openingStock: 4.0, uom: 'kg' },
  { name: 'Curcumin Oil', openingStock: 15.5, uom: 'kg' },
  { name: 'Rice Brain Oil', openingStock: 650, uom: 'lit' },
] as const;

export const DEMO_INITIAL_STOCK_MAP: Record<string, number> = Object.fromEntries(
  CONFIRMED_OPENING_STOCK_2026_11_28.map((item) => [item.name, item.openingStock])
);
