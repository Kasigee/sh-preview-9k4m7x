// Lay out real buttons so long names can wrap, zoom and receive keyboard
// focus. The SVG underneath only draws relationships present in the bundle.
export function createKnowledgeGraph(data, catalog, openItem) {
  const select = document.getElementById('graph-sys-select');
  const map = document.getElementById('kg-map');
  const svg = document.getElementById('kg-links');
  const columns = document.getElementById('kg-columns');
  const controls = document.querySelector('.graph-controls');
  const info = document.getElementById('kg-info');
  const hint = 'Select an item to trace its connections. This graph shows a sample of the database.';
  let links = [], buttons = [], active;
  for (const system of data.organ_systems) select.add(new Option(system.name, system.id));

  function positionLinks() {
    if (!map.offsetWidth) return;
    const area = map.getBoundingClientRect();
    for (const { from, to, line } of links) {
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const x1 = a.right - area.left, x2 = b.left - area.left;
      const y1 = a.top + a.height / 2 - area.top, y2 = b.top + b.height / 2 - area.top;
      const mid = (x1 + x2)/2;
      line.setAttribute('d', `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`);
    }
  }
  new ResizeObserver(positionLinks).observe(map);

  function highlight(button, item) {
    active = active === button ? null : button;
    const related = new Set();
    for (const {from,to,line} of links) {
      const hit = from === active || to === active;
      if (hit) related.add(from === active ? to : from);
      line.classList.toggle('linked', hit);
    }
    map.classList.toggle('tracing', !!active);
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(b === active));
      b.classList.toggle('linked', related.has(b));
    }
    info.textContent = hint;
    if (!active) return;
    const text = document.createElement('span');
    text.textContent = [item.label, item.note, related.size === 1 ? '1 link shown' : related.size + ' links shown'].filter(Boolean).join(' · ');
    info.replaceChildren(text);
    if (item.action) {
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn btn-accent';
      go.textContent = item.action;
      go.onclick = () => openItem(item);
      info.append(go);
    }
  }

  function render() {
    const sys = select.value;
    const belongs = item => item.organ_system_id === sys;
    const structs = data.anatomical_structures.filter(s => belongs(s) && s.has_3d_mesh && catalog.byId.has(s.ontology_id)).slice(0,9);
    const cells = structs.flatMap(s => (data.cell_markers_by_structure[s.ontology_id] || []).slice(0,2)
      .map(c => ({...c, parent:s.ontology_id}))).slice(0,9);
    const genes = data.genes.filter(belongs).slice(0,10);
    const diseases = data.diseases.filter(belongs);
    const structures = data.pdb_structures.filter(belongs);
    const targets = [
      { title:'Anatomy', code:'UBERON', items:structs.map(s => ({
        id:s.ontology_id, label:catalog.byId.get(s.ontology_id).title || s.name, kind:'structure', note:s.ontology_id, action:'View in atlas'
      })) },
      { title:'Cells', code:'ASCT+B', items:cells.map(c => ({
        label:c.name, kind:'cell', note:(c.biomarkers || []).join(', '), parent:c.parent, genes:c.biomarkers
      })) },
      { title:'Genes', code:'HGNC · UniProt', items:genes.map(g => ({
        id:g.gene_symbol, label:g.gene_symbol, kind:'gene', note:g.protein_name, hasPdb:g.has_local_3d_pdb, action:g.has_local_3d_pdb ? 'View protein' : 'View system'
      })) },
      { title:'Conditions', code:'MONDO', items:diseases.map(d => ({
        id:d.id, label:d.name, kind:'disease', note:d.id, action:'View simulation'
      })) },
      { title:'Drugs and proteins', code:'ChEMBL · PDB', items:[
        ...structures.slice(0,10).map(p => ({label:'PDB ' + p.pdb_id + ' · ' + p.gene_symbol, kind:'pdb', gene:p.gene_symbol, action:'View protein'})),
        ...diseases.flatMap(d => (d.drugs || []).slice(0,4).map(dr => ({
          label:dr.name, kind:'drug', note:dr.chembl_id, disease:d.id
        })))
      ].slice(0,10) }
    ];
    const byId = new Map();
    links = []; buttons = []; active = null;
    info.textContent = hint;
    map.classList.remove('tracing');
    columns.replaceChildren();
    controls.replaceChildren();
    svg.replaceChildren();
    for (const {title, code, items} of targets) {
      const col = document.createElement('section');
      const heading = document.createElement('h2');
      heading.textContent = title;
      const sub = document.createElement('span');
      sub.textContent = code;
      heading.append(sub);
      col.append(heading);
      const list = document.createElement('div');
      col.append(list);
      columns.append(col);
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.className = 'btn';
      jump.textContent = title;
      jump.onclick = () => col.scrollIntoView({block:'nearest', inline:'start'});
      controls.append(jump);
      if (!items.length) list.textContent = 'No entries in this sample';
      for (const item of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = item.label;
        b.setAttribute('aria-pressed','false');
        b.onclick = () => highlight(b,item);
        list.append(b);
        item.button = b;
        buttons.push(b);
        if (item.id) byId.set(item.id,b);
      }
    }
    function connect(source, button) {
      const from = typeof source === 'string' ? byId.get(source) : source;
      if (!from || !button) return;
      const line = document.createElementNS(svg.namespaceURI, 'path');
      svg.append(line);
      links.push({from, to:button, line});
    }
    for (const {items} of targets) for (const item of items) {
      if (item.parent) connect(item.parent,item.button);
      for (const symbol of item.genes || []) connect(item.button,byId.get(symbol));
      if (item.gene) connect(item.gene,item.button);
      if (item.disease) connect(item.disease,item.button);
    }
    for (const d of diseases) {
      connect(d.primary_uberon,byId.get(d.id));
      // Synthetic simulation entries may have no Open Targets data.
      for (const gene of d.targets || []) connect(gene.gene_symbol,byId.get(d.id));
    }
    positionLinks();
  }
  select.onchange = () => {
    render();
    map.parentElement.scrollTo(0,0);
  };
  return render;
}
