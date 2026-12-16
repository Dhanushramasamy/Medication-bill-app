type Material = { id: string; name: string; unit: 'kg'; is_active: boolean };
function config() { const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''; const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ''; if (!url || !key) throw new Error('Supabase connection is missing.'); return { url, key }; }
function headers(key: string, json = false) { return { apikey: key, Authorization: `Bearer ${key}`, ...(json ? { 'Content-Type': 'application/json', Prefer: 'return=representation' } : {}) }; }
async function api(path: string, init?: RequestInit) { const { url, key } = config(); const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers(key, Boolean(init?.body)), ...(init?.headers || {}) } }); if (!res.ok) throw new Error(`Materials database request failed (${res.status}).`); return res.json(); }

const catalog = () => api('material_catalog?select=id,name,unit,is_active&order=name.asc') as Promise<Material[]>;

export async function fetchMaterials() {
  const [all, loads, loadItems, grinding, grindingItems] = await Promise.all([
    catalog(),
    api('material_loads?select=*&order=load_date.desc,created_at.desc'),
    api('material_load_items?select=*'),
    api('material_grinding_entries?select=*&order=grinding_date.desc,created_at.desc'),
    api('material_grinding_items?select=*'),
  ]);
  // Keep the names and stock of archived materials with recorded activity.
  const balance = all.map(material => {
    const received = (loadItems as Array<{material_id:string;weight_kg:number}>)
      .filter(x => x.material_id === material.id).reduce((a, x) => a + Number(x.weight_kg), 0);
    const used = (grindingItems as Array<{material_id:string;total_kg:number}>)
      .filter(x => x.material_id === material.id).reduce((a, x) => a + Number(x.total_kg), 0);
    return { ...material, received, used, balance: received - used };
  }).filter(item => item.is_active || item.received || item.used);
  return { materials: all.filter(item => item.is_active), loads, loadItems, grinding, grindingItems, balance };
}

function checkId(id: string) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) throw new Error('Invalid material ID.');
}

async function updateMaterial(id: string, active: boolean, changes: Partial<Pick<Material, 'name' | 'is_active'>>) {
  checkId(id);
  const rows = await api(`material_catalog?id=eq.${id}&is_active=eq.${active}`, {
    method: 'PATCH', body: JSON.stringify(changes),
  });
  if (!rows.length) throw new Error('This material has changed. Refresh the list and try again.');
  return rows;
}

export async function saveMaterial(value: unknown, id?: string) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) throw new Error('Enter a material name.');
  if (id !== undefined) checkId(id);
  const existing = (await catalog()).find(row =>
    row.id !== id && row.name.trim().replace(/\s+/g, ' ').toLowerCase() === name.toLowerCase()
  );
  if (existing) {
    if (existing.is_active) throw new Error('This material is already in the list.');
    if (id !== undefined) throw new Error('This name belongs to a removed material. Add it again to bring it back.');
    // Re-adding a removed name restores the original stock and history.
    return updateMaterial(existing.id, false, { name, is_active: true });
  }
  if (id !== undefined) return updateMaterial(id, true, { name });
  return api('material_catalog', { method: 'POST', body: JSON.stringify({ name, unit: 'kg', is_active: true }) });
}

export function removeMaterial(id: string) {
  return updateMaterial(id, true, { is_active: false });
}

// Reject stale selections before writing a load or batch header.
async function checkMaterials(items: Array<{ materialId: string }>) {
  if (!Array.isArray(items) || !items.length) throw new Error('Choose a material.');
  const active = new Set((await catalog()).filter(item => item.is_active).map(item => item.id));
  if (items.some(item => !active.has(item.materialId))) {
    throw new Error('A material is no longer available. Refresh and choose another material.');
  }
}

export async function addLoad(body: { loadDate:string; lotNumber:string; vehicleNumber:string; items:Array<{materialId:string;weightKg:number}> }) {
  await checkMaterials(body.items);
  const load = (await api('material_loads', { method:'POST', body: JSON.stringify({ load_date:body.loadDate, lot_number:body.lotNumber.trim(), vehicle_number:body.vehicleNumber.trim() }) }))[0]; await api('material_load_items', { method:'POST', body: JSON.stringify(body.items.map(item=>({ load_id:load.id, material_id:item.materialId, weight_kg:item.weightKg }))) }); return fetchMaterials(); }
export async function addGrinding(body: { date:string; batchGroup:string; tons:number; items:Array<{materialId:string;kgPerTon:number}> }) {
  await checkMaterials(body.items);
  const entry=(await api('material_grinding_entries',{method:'POST',body:JSON.stringify({grinding_date:body.date,batch_group:body.batchGroup,tons:body.tons})}))[0]; await api('material_grinding_items',{method:'POST',body:JSON.stringify(body.items.map(item=>({grinding_entry_id:entry.id,material_id:item.materialId,kg_per_ton:item.kgPerTon,total_kg:item.kgPerTon*body.tons}))) }); return fetchMaterials(); }
