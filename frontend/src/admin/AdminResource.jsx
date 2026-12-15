import { useEffect, useRef, useState } from "react";
import { ImagePlus, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { resolveMediaUrl } from "../services/api.js";
import { adminRequest } from "./adminApi.js";
import { getImagePath } from "./adminResources.js";

function isChecked(value) {
  return value === true || value === 1 || value === "1" || value === "true";
}

function displayValue(value, key) {
  if (key === "is_active") return isChecked(value) ? "Active" : "Inactive";
  if (key === "is_featured") return isChecked(value) ? "Featured" : "—";
  if (key === "stock_status") return String(value || "—").replaceAll("_", " ");
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

function additionalSpecifications(specifications) {
  return (Array.isArray(specifications) ? specifications : []).filter(({ name }) => !/^(?:model(?:\s*(?:number|no\.?)?)?|capacity(?:\s*unit)?|unit|size(?:\s*\/\s*(?:specification|rating))?|(?:electrical\s*)?rating|packing(?:\s*\/\s*unit)?|unit\s*packing)$/i.test(String(name || "")));
}

export default function AdminResource({ config, resource, token, onChanged, onBulkImport }) {
  const singularTitle = config.title === "Categories" ? "Category" : config.title.replace(/s$/, "");
  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState({ categories: [], brands: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filters, setFilters] = useState({ brand: "", category: "", stock_status: "", status: "" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pagination, setPagination] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editorLoading, setEditorLoading] = useState(false);
  const [filePreviews, setFilePreviews] = useState({});
  const loadSequence = useRef(0);

  async function load(signal) {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (resource === "products") {
        params.set("page", String(page));
        params.set("limit", String(pageSize));
        if (debouncedSearch) params.set("search", debouncedSearch);
        Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
      } else if (resource === "brands") {
        params.set("page", String(page));
        params.set("limit", "20");
        if (debouncedSearch) params.set("search", debouncedSearch);
      }
      const listEndpoint = params.size ? `${config.listEndpoint}?${params.toString()}` : config.listEndpoint;
      const results = await adminRequest(token, listEndpoint, { signal });
      if (sequence !== loadSequence.current) return;
      setRows(results.data || []);
      setPagination(["brands", "products"].includes(resource) ? results.pagination || null : null);
    } catch (requestError) {
      if (requestError.name === "AbortError") return;
      if (sequence !== loadSequence.current) return;
      setError(requestError.message);
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [config.listEndpoint, token, resource, page, pageSize, debouncedSearch, filters]);

  useEffect(() => {
    if (resource !== "products") return undefined;
    const controller = new AbortController();
    Promise.all([
      adminRequest(token, "/categories/admin/list", { signal: controller.signal }),
      adminRequest(token, "/brands/admin/list", { signal: controller.signal }),
    ]).then(([categories, brands]) => {
      if (!controller.signal.aborted) setLookups({ categories: categories.data || [], brands: brands.data || [] });
    }).catch((requestError) => {
      if (!controller.signal.aborted && requestError.name !== "AbortError") setError(requestError.message);
    });
    return () => controller.abort();
  }, [resource, token]);

  async function openEditor(row) {
    setFilePreviews({});
    setEditing(row);
    if (resource !== "products" || !row?.id) return;
    setEditorLoading(true);
    try {
      const result = await adminRequest(token, `/products/admin/${row.id}`);
      setEditing(result.data || row);
    } catch (requestError) {
      setError(requestError.message);
      setEditing(null);
    } finally {
      setEditorLoading(false);
    }
  }

  function closeEditor() {
    setFilePreviews({});
    setEditing(null);
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const payload = new FormData();
    const hasFileFields = config.fields.some((field) => field.type === "file");
    for (const field of config.fields) {
      if (field.type === "file") {
        const selectedFiles = form.getAll(field.name).filter((value) => value instanceof File && value.size > 0);
        selectedFiles.forEach((file) => payload.append(config.uploadField, file));
        continue;
      }
      if (field.type === "checkbox") {
        payload.append(field.name, form.get(field.name) === "on" ? "true" : "false");
        continue;
      }
      const value = form.get(field.name);
      if (["model", "capacity", "capacity_unit", "size", "rating", "packing"].includes(field.name)) {
        payload.append(field.name, value || "");
        continue;
      }
      if (field.name === "specifications" && field.format === "json") {
        try {
          const parsed = value ? JSON.parse(value) : [];
          if (!Array.isArray(parsed)) throw new Error("Specifications must be a JSON array.");
          payload.append(field.name, JSON.stringify(parsed));
        } catch {
          setError("Specifications must be a valid JSON array.");
          setBusy(false);
          return;
        }
      } else if (value !== null && value !== "") {
        payload.append(field.name, value);
      }
    }

    const hasUploadedFile = config.fields
      .filter((field) => field.type === "file")
      .some((field) => form.getAll(field.name).some((value) => value instanceof File && value.size > 0));
    if (config.requireImageOnCreate && !editing?.id && !hasUploadedFile) {
      setError(`${singularTitle} image is required.`);
      setBusy(false);
      return;
    }

    try {
      const isEditing = Boolean(editing?.id);
      const path = isEditing ? `${config.endpoint}/${editing.id}` : config.endpoint;
      // Page copy has no upload field. Sending it as multipart leaves req.body
      // empty because the pages API intentionally accepts JSON only.
      const body = hasFileFields ? payload : JSON.stringify(Object.fromEntries(payload.entries()));
      const result = await adminRequest(token, path, { method: isEditing ? "PUT" : "POST", body });
      setEditing(null);
      setFilePreviews({});
      setNotice(`${singularTitle} saved.`);
      if (isEditing && result.data) {
        setRows((currentRows) => currentRows.map((row) => row.id === result.data.id ? { ...row, ...result.data } : row));
      } else {
        await load();
      }
      onChanged();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row) {
    if (!window.confirm(`Delete "${row.name || row.title || row.id}"? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await adminRequest(token, `${config.endpoint}/${row.id}`, { method: "DELETE" });
      setNotice("Item deleted.");
      if (resource === "brands" && rows.length === 1 && page > 1) setPage((currentPage) => currentPage - 1);
      else await load();
      onChanged();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-page">
      <div className="admin-page-heading">
        <div><span className="admin-eyebrow">CONTENT MANAGEMENT</span><h1>{config.title}</h1><p>{config.description}</p></div>
        <div className="admin-page-actions">{resource === "products" && <button className="admin-button admin-button--quiet" onClick={onBulkImport}><Upload size={17} /> Bulk Import</button>}<button className="admin-button admin-button--primary" onClick={() => openEditor({})}><Plus size={17} /> Add {singularTitle}</button></div>
      </div>
      {notice && <div className="admin-alert admin-alert--success">{notice}</div>}
      {error && <div className="admin-alert admin-alert--error" role="alert"><span>{error}</span><button type="button" className="admin-button admin-button--quiet" onClick={() => load()}>Retry</button></div>}
      <div className="admin-table-tools">
        <label className="admin-search"><Search size={17} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={`Search ${config.title.toLowerCase()}...`} /></label>
        {resource === "products" && <div className="admin-product-filters">
          <select aria-label="Filter products by brand" value={filters.brand} onChange={(event) => { setFilters((current) => ({ ...current, brand: event.target.value })); setPage(1); }}><option value="">All brands</option>{lookups.brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select>
          <select aria-label="Filter products by category" value={filters.category} onChange={(event) => { setFilters((current) => ({ ...current, category: event.target.value })); setPage(1); }}><option value="">All categories</option>{lookups.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          <select aria-label="Filter products by stock" value={filters.stock_status} onChange={(event) => { setFilters((current) => ({ ...current, stock_status: event.target.value })); setPage(1); }}><option value="">All stock</option><option value="in_stock">In stock</option><option value="limited">Limited</option><option value="out_of_stock">Out of stock</option><option value="price_on_request">Price on request</option></select>
          <select aria-label="Filter products by status" value={filters.status} onChange={(event) => { setFilters((current) => ({ ...current, status: event.target.value })); setPage(1); }}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
          <select aria-label="Products per page" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}><option value="25">25 / page</option><option value="50">50 / page</option><option value="100">100 / page</option></select>
          <button className="admin-button admin-button--quiet admin-clear-filters" type="button" disabled={!search && !Object.values(filters).some(Boolean)} onClick={() => { setSearch(""); setFilters({ brand: "", category: "", stock_status: "", status: "" }); setPage(1); }}>Clear filters</button>
        </div>}
        <span>{pagination?.total ?? rows.length} items</span>
      </div>
      <div className="admin-table-wrap">
        <table className={`admin-table${resource === "products" ? " admin-table--products" : ""}`}>
          <thead><tr>{config.columns.map((column) => <th key={column.key}>{column.label}</th>)}<th className="admin-actions-heading">Actions</th></tr></thead>
          <tbody>
            {loading ? Array.from({ length: resource === "products" ? 8 : 5 }, (_, index) => <tr className="admin-table-skeleton" key={index}>{config.columns.map((column) => <td key={column.key}><span /></td>)}<td><span /></td></tr>)
              : rows.length ? rows.map((row) => (
                <tr key={row.id}>
                  {config.columns.map((column) => (
                    <td key={column.key} data-label={column.label} className={column.key === "name" ? "admin-product-name-cell" : ""}>
                      {column.key === "image" || column.key === "logo_url"
                        ? getImagePath(resource, row)
                          ? <img loading="lazy" decoding="async" className={`admin-table-image${resource === "brands" ? " admin-table-image--logo" : ""}`} src={resolveMediaUrl(getImagePath(resource, row))} alt={resource === "brands" ? `${row.name} logo` : ""} />
                          : <span className="admin-image-placeholder"><ImagePlus size={17} /></span>
                        : ["stock_status", "is_active"].includes(column.key)
                          ? <span className={`admin-table-badge admin-table-badge--${String(row[column.key] ?? "").replaceAll("_", "-") || "unknown"}`}>{displayValue(row[column.key], column.key)}</span>
                          : displayValue(row[column.key] ?? (column.key === "category_name" ? row.category : column.key === "brand_name" ? row.brand : undefined), column.key)}
                    </td>
                  ))}
                  <td className="admin-row-actions" data-label="Actions">
                    <button className="admin-icon-button" aria-label="Edit" onClick={() => openEditor(row)}><Pencil size={16} /></button>
                    <button className="admin-icon-button admin-icon-button--danger" aria-label="Delete" onClick={() => remove(row)} disabled={busy}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))
                : <tr><td className="admin-table-message" colSpan={config.columns.length + 1}>No items found.</td></tr>}
          </tbody>
        </table>
      </div>
      {["brands", "products"].includes(resource) && pagination?.totalPages > 1 && (
        <nav className="admin-pagination" aria-label={`${config.title} pages`}>
          <button className="admin-button admin-button--quiet" type="button" disabled={loading || page <= 1} onClick={() => setPage((currentPage) => currentPage - 1)}>Previous</button>
          <span>Page {page} of {pagination.totalPages}</span>
          <button className="admin-button admin-button--quiet" type="button" disabled={loading || page >= pagination.totalPages} onClick={() => setPage((currentPage) => currentPage + 1)}>Next</button>
        </nav>
      )}
      {editing !== null && (
        <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}>
          <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-form-title">
            <header className="admin-modal-header"><div><span className="admin-eyebrow">MANAGE CONTENT</span><h2 id="admin-form-title">{editing.id ? "Edit" : "Add"} {singularTitle}</h2></div><button className="admin-icon-button" aria-label="Close" onClick={closeEditor}><X size={20} /></button></header>
            {error && <div className="admin-alert admin-alert--error" role="alert">{error}</div>}
            {editorLoading ? <div className="admin-table-message">Loading product details...</div> : <form className="admin-form" onSubmit={save}>
              {config.fields.map((field) => {
                const current = editing[field.previewField || field.name];
                const value = field.name === "specifications"
                  ? JSON.stringify(additionalSpecifications(editing.specifications), null, 2)
                  : editing[field.name] ?? "";
                if (field.type === "file") {
                  const preview = filePreviews[field.name];
                  const currentImage = typeof current === "string" && current ? resolveMediaUrl(current) : "";
                  return (
                    <label className="admin-field" key={field.name}>
                      <span>{field.label}</span>
                      {(preview?.dataUrl || currentImage) && (
                        <div className="admin-upload-preview">
                          <img className={`admin-form-preview${resource === "brands" ? " admin-form-preview--logo" : ""}`} src={preview?.dataUrl || currentImage} alt={`${editing.name || singularTitle} image preview`} />
                          <small>{preview ? `Preview: ${preview.name} (not saved yet)` : "Current saved image"}</small>
                        </div>
                      )}
                      <input
                        name={field.name}
                        type="file"
                        accept={field.accept}
                        multiple={field.multiple}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          setError("");
                          if (!file) {
                            setFilePreviews((currentPreviews) => {
                              const next = { ...currentPreviews };
                              delete next[field.name];
                              return next;
                            });
                            return;
                          }
                          if (file.size > 5 * 1024 * 1024) {
                            setError(`${field.label} must be 5 MB or smaller.`);
                            event.target.value = "";
                            setFilePreviews((currentPreviews) => {
                              const next = { ...currentPreviews };
                              delete next[field.name];
                              return next;
                            });
                            return;
                          }
                          if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                            setError(`Choose a JPG, PNG, or WEBP image for ${field.label.toLowerCase()}.`);
                            event.target.value = "";
                            setFilePreviews((currentPreviews) => {
                              const next = { ...currentPreviews };
                              delete next[field.name];
                              return next;
                            });
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === "string") {
                              setFilePreviews((currentPreviews) => ({
                                ...currentPreviews,
                                [field.name]: { dataUrl: reader.result, name: file.name },
                              }));
                            }
                          };
                          reader.onerror = () => setError(`Unable to preview ${field.label.toLowerCase()}.`);
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  );
                }
                if (field.type === "checkbox") {
                  if (field.name === "remove_logo" && (!editing.id || !editing.logo_url)) return null;
                  return <label className="admin-checkbox" key={field.name}><input name={field.name} type="checkbox" defaultChecked={editing.id ? isChecked(current) : field.name === "is_active"} /><span>{field.label}</span></label>;
                }
                if (field.type === "lookup") {
                  return <label className="admin-field" key={field.name}><span>{field.label}</span><select name={field.name} defaultValue={current ?? ""}><option value="">Select {field.label.toLowerCase()}</option>{lookups[field.lookup].map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>;
                }
                if (field.type === "select") {
                  return <label className="admin-field" key={field.name}><span>{field.label}</span><select name={field.name} defaultValue={current ?? field.options[0][0]}>{field.options.map(([option, label]) => <option key={option} value={option}>{label}</option>)}</select></label>;
                }
                if (field.type === "textarea") {
                  return <label className="admin-field admin-field--wide" key={field.name}><span>{field.label}</span><textarea name={field.name} defaultValue={value} required={field.required} rows={field.format === "json" ? 6 : 4} /></label>;
                }
                return <label className="admin-field" key={field.name}><span>{field.label}</span><input name={field.name} type={field.type || "text"} step={field.step} placeholder={field.placeholder} defaultValue={value} required={field.required} /></label>;
              })}
              <div className="admin-form-actions"><button type="button" className="admin-button admin-button--quiet" onClick={closeEditor}>Cancel</button><button type="submit" className="admin-button admin-button--primary" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button></div>
            </form>}
          </section>
        </div>
      )}
    </section>
  );
}
