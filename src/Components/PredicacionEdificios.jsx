import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import Loading from './Loading';
import { obtenerEstadoAsignacion } from '../utils/territorioAsignaciones';
import { fetchConCsrf } from '../utils/csrf';
import { TAMANO_PAGINA_TERRITORIOS, traerPaginaTerritorios } from '../utils/territorios';


const DptoButton = ({ dpto, btnClass, icon, abrirMenuDpto }) => {
    return (
        <div className="col-4 col-sm-3 col-md-2">
            <button
                className={`btn w-100 py-3 ${btnClass} d-flex flex-column align-items-center justify-content-center h-100`}
                onClick={() => abrirMenuDpto(dpto)}
            >
                <i className={`bi ${icon} fs-4 mb-1`}></i>
                <span className="fw-bold" style={{ fontSize: '0.9rem' }}>{dpto.piso}-{dpto.letra}</span>
                {dpto.estado && dpto.estado !== 'No visitado' && dpto.tocar && (
                    <span style={{ fontSize: '0.65rem' }} className="mt-1 text-truncate w-100">{dpto.estado}</span>
                )}
                {dpto.ultimaFechaTrabajada && (
                    <span style={{ fontSize: '0.55rem', opacity: 0.8 }} className="text-truncate w-100">
                        {new Date(dpto.ultimaFechaTrabajada).toLocaleDateString()}
                    </span>
                )}
            </button>
        </div>
    );
};

const PredicacionEdificios = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [territorios, setTerritorios] = useState([]);
    const [loading, setLoading] = useState(true);
    const [paginaTerritorios, setPaginaTerritorios] = useState(0);
    const [paginaTerritoriosCargada, setPaginaTerritoriosCargada] = useState(-1);
    const [hayMasTerritorios, setHayMasTerritorios] = useState(false);

    // Rutas de navegación
    const [vistaActual, setVistaActual] = useState('territorios'); // territorios, manzanas, edificios, portero
    const [territorioSel, setTerritorioSel] = useState(null);
    const [manzanaSel, setManzanaSel] = useState(null);
    const [edificioSel, setEdificioSel] = useState(null);
    const [mapaViewer, setMapaViewer] = useState(null);
    const [busquedaVistaTerritorios, setBusquedaVistaTerritorios] = useState('');
    const [paginaLocal, setPaginaLocal] = useState(0);
    const POR_PAGINA = 12;

    const api = import.meta.env.VITE_API_URL;
    const Toast = Swal.mixin({
        toast: true, position: 'top-end', showConfirmButton: false, timer: 2000, timerProgressBar: true
    });

    const pesoPiso = (pisoRaw) => {
        const p = String(pisoRaw || '').trim().toUpperCase();
        if (p === 'SS' || p === 'SUBSUELO') return -1;
        if (p === 'PB' || p === 'PLANTA BAJA' || p === '0') return 0;
        const num = parseInt(p.replace(/\D/g, ''), 10);
        return Number.isNaN(num) ? 999 : num;
    };

    const ordenarPortero = (a, b) => {
        // 1. Ordenar por piso: PB (0) -> 1 -> 2 -> ... -> 10
        // (Si prefieres pisos altos arriba como un portero real, cambia (pisoA - pisoB) por (pisoB - pisoA))
        const diffPiso = pesoPiso(a.piso) - pesoPiso(b.piso);
        if (diffPiso !== 0) return diffPiso;

        // 2. Ordenar por letra/número de dpto con orden natural (A, B, C o 1, 2, 10)
        return String(a.letra || '').localeCompare(String(b.letra || ''), 'es', {
            numeric: true,
            sensitivity: 'base'
        });
    };

    const cargarPaginaTerritorios = useCallback(async (pagina, mostrarCarga = true) => {
        if (mostrarCarga) setLoading(true);
        try {
            const data = await traerPaginaTerritorios(api, pagina);
            if (data.length === 0 && pagina > 0) {
                setHayMasTerritorios(false);
                setPaginaTerritorios(pagina - 1);
                return [];
            }
            setTerritorios(data);
            setHayMasTerritorios(data.length === TAMANO_PAGINA_TERRITORIOS);
            setPaginaTerritoriosCargada(pagina);
            return data;
        } catch (error) {
            console.error('Error al cargar territorios', error);
            Swal.fire('Error', error.message || 'No se pudieron cargar los territorios.', 'error');
            return [];
        } finally {
            if (mostrarCarga) setLoading(false);
        }
    }, [api]);

    useEffect(() => {
        cargarPaginaTerritorios(paginaTerritorios);
    }, [cargarPaginaTerritorios, paginaTerritorios]);

    // Manejar navegación directa por estado (Buscador Global o enlaces externos)
    useEffect(() => {
        if (
            paginaTerritoriosCargada !== paginaTerritorios ||
            !location.state ||
            !(location.state.edificioId || location.state.manzanaId || location.state.territorioId)
        ) return;

        let encontrado = false;
        if (location.state.edificioId) {
            for (const t of territorios) {
                for (const m of (t.manzanas || [])) {
                    const ed = (m.edificios || []).find(e => String(e.id) === String(location.state.edificioId));
                    if (ed) {
                        setTerritorioSel(t);
                        setManzanaSel(m);
                        setEdificioSel(ed);
                        setVistaActual('portero');
                        encontrado = true;
                        break;
                    }
                }
                if (encontrado) break;
            }
        } else if (location.state.manzanaId) {
            for (const t of territorios) {
                const m = (t.manzanas || []).find(man => String(man.id) === String(location.state.manzanaId));
                if (m) {
                    setTerritorioSel(t);
                    setManzanaSel(m);
                    setVistaActual('edificios');
                    encontrado = true;
                    break;
                }
            }
        } else if (location.state.territorioId) {
            const t = territorios.find(ter =>
                String(ter.id) === String(location.state.territorioId) ||
                (location.state.territorioNumero != null &&
                    String(ter.numero) === String(location.state.territorioNumero))
            );
            if (t) {
                setTerritorioSel(t);
                setVistaActual('manzanas');
                encontrado = true;
            }
        }

        if (encontrado) {
            navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
        } else if (hayMasTerritorios) {
            setPaginaTerritorios(pagina => pagina + 1);
        } else {
            navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
        }
    }, [hayMasTerritorios, location, navigate, paginaTerritorios, paginaTerritoriosCargada, territorios]);

    // Funciones de navegación
    const irAManzanas = (t) => { setTerritorioSel(t); setVistaActual('manzanas'); };
    const irAEdificios = (m) => { setManzanaSel(m); setVistaActual('edificios'); };
    const irAPortero = (e) => { setEdificioSel(e); setVistaActual('portero'); };
    const volver = () => {
        if (vistaActual === 'portero') setVistaActual('edificios');
        else if (vistaActual === 'edificios') setVistaActual('manzanas');
        else if (vistaActual === 'manzanas') setVistaActual('territorios');
        else if (vistaActual === 'estadisticas') setVistaActual('territorios');
    };

    // Actualizar un departamento
    const actualizarDpto = async (dpto, nuevoEstado, nuevoTocar, observacionesExtra = null) => {
        const fechaStr = new Date().toLocaleDateString();
        let nuevoHistorial = dpto.historial || '';
        // Agregar al historial si cambió el estado o es un registro explícito
        if (nuevoEstado !== 'No visitado') {
            const entry = `${fechaStr}: ${nuevoEstado}`;
            let lineas = nuevoHistorial.split('\n').filter(l => l.trim() !== '');
            // Evitar duplicados del mismo día con el mismo estado
            if (lineas.length === 0 || lineas[lineas.length - 1] !== entry) {
                lineas.push(entry);
                if (lineas.length > 6) lineas = lineas.slice(lineas.length - 6); // Mantener últimos 6
                nuevoHistorial = lineas.join('\n');
            }
        }

        const updated = {
            ...dpto,
            estado: nuevoEstado,
            tocar: nuevoTocar,
            ultimaFechaTrabajada: new Date().toISOString(),
            historial: nuevoHistorial
        };
        if (observacionesExtra !== null) updated.observaciones = observacionesExtra;

        try {
            const res = await fetchConCsrf(`${api}/departamentos/editar/${dpto.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(updated)
            });
            if (res.ok) {
                Toast.fire({ icon: 'success', title: 'Guardado' });
                // Refetch silencioso para actualizar en pantalla
                await cargarPaginaTerritorios(paginaTerritorios, false);
            }
        } catch {
            Toast.fire({ icon: 'error', title: 'Error al guardar' });
        }
    };

    const abrirMenuDpto = (dpto) => {
        const historialHtml = dpto.historial
            ? dpto.historial.split('\n').map(l => `<div><i class="bi bi-clock-history me-1"></i> ${l}</div>`).join('')
            : '<em>No hay visitas previas.</em>';

        Swal.fire({
            title: `Timbre ${dpto.piso}-${dpto.letra}`,
            html: `
                <div class="mb-3 text-start small text-body-secondary p-2 bg-body-tertiary rounded border" style="max-height: 100px; overflow-y: auto;">
                    <strong class="text-body">Historial de Visitas:</strong><br/>
                    ${historialHtml}
                </div>
                <div class="d-grid gap-2">
                    <button id="btn-revisita" class="btn btn-info text-white fw-bold"><i class="bi bi-star-fill text-warning me-1"></i>Revisita</button>
                    <button id="btn-atendio" class="btn btn-success fw-bold">Atendió</button>
                    <button id="btn-noencasa" class="btn btn-warning fw-bold">No Atendio</button>

                      <button id="btn-novisitado" class="btn btn-outline-secondary fw-bold">Restablecer (No visitado)</button>
                    <hr/>
                    <button id="btn-notocar" class="btn ${dpto.tocar ? 'btn-danger' : 'btn-outline-danger'} fw-bold">
                        <i class="bi bi-slash-circle me-1"></i> ${dpto.tocar ? 'Marcar como NO TOCAR' : 'Volver a TOCAR'}
                    </button>
                </div>
            `,
            showConfirmButton: false,
            showCloseButton: true,
            didOpen: () => {
                document.getElementById('btn-revisita').addEventListener('click', async () => {
                    Swal.close();
                    const { value: obs } = await Swal.fire({
                        title: 'Observaciones de la Revisita',
                        input: 'textarea',
                        inputPlaceholder: 'Ej: Se llama Juan, dejamos la Atalaya...',
                        showCancelButton: true,
                        confirmButtonText: 'Guardar',
                        cancelButtonText: 'Cancelar'
                    });
                    if (obs !== undefined) {
                        const usuarioId = localStorage.getItem('usuarioId');
                        // Para revisita pasamos también publicador
                        const updated = { ...dpto, publicador: { id: usuarioId } };
                        actualizarDpto(updated, 'Revisita', dpto.tocar, obs);
                    }
                });
                document.getElementById('btn-atendio').addEventListener('click', () => {
                    Swal.close(); actualizarDpto(dpto, 'Atendió', dpto.tocar);
                });
                document.getElementById('btn-noencasa').addEventListener('click', () => {
                    Swal.close(); actualizarDpto(dpto, 'No Atendió', dpto.tocar);
                });
                document.getElementById('btn-novisitado')?.addEventListener('click', () => {
                    Swal.close(); actualizarDpto(dpto, 'No visitado', dpto.tocar);
                });
                document.getElementById('btn-notocar').addEventListener('click', () => {
                    Swal.close(); actualizarDpto(dpto, dpto.estado, !dpto.tocar);
                });
            }
        });
    };

    if (loading) return <div className="mt-4"><Loading type="cards" count={6} /></div>;

    // Obtener referencias actualizadas
    const tActual = territorioSel ? territorios.find(t => t.id === territorioSel.id) : null;
    const mActual = tActual && manzanaSel ? tActual.manzanas?.find(m => m.id === manzanaSel.id) : null;
    const eActual = mActual && edificioSel ? mActual.edificios?.find(e => e.id === edificioSel.id) : null;

    const isPublicador = localStorage.getItem('privilegio') === 'ROLE_PUB' || !localStorage.getItem('privilegio');

    return (
        <div className="container mt-4 mb-5">
            <div className="d-flex justify-content-between align-items-center mb-4">
                <h2 className="h4 text-primary fw-bold m-0">
                    <i className="bi bi-buildings me-2"></i>Predicación de Edificios
                </h2>
                {vistaActual === 'territorios' ? (
                    !isPublicador && (
                        <button className="btn btn-outline-primary btn-sm fw-bold shadow-sm" onClick={() => setVistaActual('estadisticas')}>
                            <i className="bi bi-bar-chart-fill me-1"></i> Estadísticas
                        </button>
                    )
                ) : (
                    <button className="btn btn-outline-secondary btn-sm shadow-sm" onClick={() => setVistaActual('territorios')}>
                        <i className="bi bi-house-door-fill me-1"></i> Inicio
                    </button>
                )}
            </div>

            {/* BREADCRUMBS */}
            {vistaActual !== 'territorios' && (
                <div className="mb-3 d-flex align-items-center bg-body p-2 rounded shadow-sm border">
                    <button className="btn btn-sm btn-light rounded-circle me-2" onClick={volver}><i className="bi bi-arrow-left"></i></button>
                    <div className="text-muted small fw-semibold overflow-hidden text-truncate">
                        Territorio {tActual?.numero}
                        {vistaActual !== 'manzanas' && ` > ${mActual?.nombre}`}
                        {vistaActual === 'portero' && ` > ${eActual?.direccion}`}
                    </div>
                </div>
            )}
            {/* VISTA 1: TERRITORIOS */}
            {vistaActual === 'territorios' && (() => {
                const hoy = new Date();

                // 1. Filtrado solo por buscador en memoria
                const territoriosFiltrados = territorios.filter(t => {
                    if (!busquedaVistaTerritorios.trim()) return true;
                    const q = busquedaVistaTerritorios.toLowerCase();
                    const estadoAsignacion = obtenerEstadoAsignacion(t, hoy);
                    const nombreAsignado = estadoAsignacion
                        ? `${estadoAsignacion.usuario.nombre || ''} ${estadoAsignacion.usuario.apellido || ''}`.toLowerCase()
                        : '';
                    return String(t.numero).toLowerCase().includes(q) || nombreAsignado.includes(q);
                });

                // 2. Paginación en memoria (de a 12 tarjetas)
                const totalPaginas = Math.max(1, Math.ceil(territoriosFiltrados.length / POR_PAGINA));
                const paginaSegura = Math.min(paginaLocal, totalPaginas - 1);
                const territoriosPaginados = territoriosFiltrados.slice(
                    paginaSegura * POR_PAGINA,
                    (paginaSegura + 1) * POR_PAGINA
                );

                return (
                    <>
                        {/* BUSCADOR */}
                        {territorios.length > 0 && (
                            <div className="row mb-3">
                                <div className="col-12 col-md-6 col-lg-4">
                                    <div className="input-group input-group-sm shadow-sm">
                                        <span className="input-group-text bg-body border-end-0">
                                            <i className="bi bi-search text-muted"></i>
                                        </span>
                                        <input
                                            type="text"
                                            className="form-control bg-body border-start-0"
                                            placeholder="Buscar territorio o persona..."
                                            value={busquedaVistaTerritorios}
                                            onChange={(e) => {
                                                setBusquedaVistaTerritorios(e.target.value);
                                                setPaginaLocal(0);
                                            }}
                                        />
                                        {busquedaVistaTerritorios && (
                                            <button
                                                className="btn btn-outline-secondary border-start-0"
                                                type="button"
                                                onClick={() => {
                                                    setBusquedaVistaTerritorios('');
                                                    setPaginaLocal(0);
                                                }}
                                            >
                                                <i className="bi bi-x"></i>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* GRILLA DE TARJETAS */}
                        <div className="row g-3">
                            {territoriosPaginados.length === 0 ? (
                                <div className="col-12 text-center text-muted py-5">
                                    {territorios.length === 0 ? 'No hay territorios creados.' : 'No se encontraron territorios con esa búsqueda.'}
                                </div>
                            ) : (
                                territoriosPaginados.map(t => {
                                    const estadoAsignacion = obtenerEstadoAsignacion(t, hoy);
                                    let diffDays = null;
                                    let tieneAlarma = false;
                                    let textoAlarma = '';

                                    if (!t.ultimaFechaTrabajada) {
                                        tieneAlarma = true;
                                        textoAlarma = '¡Alarma! Sin trabajar';
                                    } else {
                                        const f = new Date(t.ultimaFechaTrabajada);
                                        diffDays = Math.ceil(Math.abs(hoy - f) / (1000 * 60 * 60 * 24));
                                        if (diffDays >= 120) {
                                            tieneAlarma = true;
                                            textoAlarma = `¡Alarma! Hace ${Math.floor(diffDays / 30)} meses`;
                                        }
                                    }

                                    return (
                                        <div className="col-12 col-md-6 col-lg-4" key={t.id}>
                                            <div
                                                className={`card h-100 border-0 shadow-sm ${!isPublicador && tieneAlarma ? 'border-start border-4 border-danger' : ''}`}
                                                onClick={() => irAManzanas(t)}
                                                style={{ cursor: 'pointer' }}
                                            >
                                                <div className="card-body d-flex justify-content-between align-items-center">
                                                    <div>
                                                        <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                                                            <h5 className="fw-bold mb-0">Territorio {t.numero}</h5>
                                                            {!isPublicador && tieneAlarma && (
                                                                <span className="badge bg-danger bg-opacity-10 text-danger border border-danger rounded-pill px-2 py-1" style={{ fontSize: '0.7rem' }}>
                                                                    <i className="bi bi-bell-fill me-1"></i> {textoAlarma}
                                                                </span>
                                                            )}
                                                            {!isPublicador && !tieneAlarma && diffDays !== null && diffDays <= 30 && (
                                                                <span className="badge bg-success bg-opacity-10 text-success border border-success rounded-pill px-2 py-1" style={{ fontSize: '0.7rem' }}>
                                                                    <i className="bi bi-check-circle-fill me-1"></i> Al día ({diffDays}d)
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-muted small mt-1">
                                                            <i className="bi bi-grid-3x3 me-1"></i> {t.manzanas?.length || 0} Manzanas
                                                        </div>
                                                        {!isPublicador && (
                                                            <div className="text-muted small mt-1">
                                                                <i className="bi bi-calendar-check me-1"></i>
                                                                Última visita: {t.ultimaFechaTrabajada ? new Date(t.ultimaFechaTrabajada).toLocaleDateString() : 'Ninguna'}
                                                            </div>
                                                        )}
                                                        <div className={`badge mt-2 ${estadoAsignacion ? 'bg-primary-subtle text-primary-emphasis border border-primary-subtle' : 'bg-body-tertiary text-body-secondary border'}`}>
                                                            <i className={`bi ${estadoAsignacion ? 'bi-person-check' : 'bi-person-dash'} me-1`}></i>
                                                            {estadoAsignacion
                                                                ? `${estadoAsignacion.tipo === 'salida' ? 'Reservado para salida' : 'Asignado a'}: ${[estadoAsignacion.usuario.nombre, estadoAsignacion.usuario.apellido].filter(Boolean).join(' ')}`
                                                                : 'Sin asignar'}
                                                        </div>
                                                    </div>
                                                    <i className="bi bi-chevron-right text-primary fs-4"></i>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* PAGINACIÓN INSTANTÁNEA EN MEMORIA */}
                        {totalPaginas > 1 && (
                            <div className="d-flex justify-content-center align-items-center gap-3 mt-4">
                                <button
                                    className="btn btn-sm btn-outline-secondary"
                                    disabled={paginaSegura === 0}
                                    onClick={() => {
                                        setPaginaLocal(paginaSegura - 1);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                >
                                    <i className="bi bi-chevron-left me-1"></i>Anterior
                                </button>
                                <span className="small text-muted">
                                    Página <strong>{paginaSegura + 1}</strong> de {totalPaginas}
                                </span>
                                <button
                                    className="btn btn-sm btn-outline-secondary"
                                    disabled={paginaSegura >= totalPaginas - 1}
                                    onClick={() => {
                                        setPaginaLocal(paginaSegura + 1);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                >
                                    Siguiente<i className="bi bi-chevron-right ms-1"></i>
                                </button>
                            </div>
                        )}
                    </>
                );
            })()}






            {/* VISTA 2: MANZANAS */}
            {
                vistaActual === 'manzanas' && tActual && (
                    <div className="row g-3">
                        <div className="col-12">
                            {tActual.imagen && (
                                <button onClick={() => setMapaViewer(tActual.imagen)} className="btn btn-outline-info w-100 bg-body shadow-sm fw-bold mb-3">
                                    <i className="bi bi-map me-2"></i> Ver Mapa del Territorio
                                </button>
                            )}
                        </div>
                        {(!tActual.manzanas || tActual.manzanas.length === 0) ? (
                            <div className="col-12 text-center text-muted py-5">Este territorio no tiene manzanas.</div>
                        ) : (
                            tActual.manzanas.map(m => (
                                <div className="col-12 col-md-6" key={m.id}>
                                    <div className="card h-100 border-0 shadow-sm" onClick={() => irAEdificios(m)} style={{ cursor: 'pointer' }}>
                                        <div className="card-body">
                                            <div className="d-flex justify-content-between">
                                                <h5 className="fw-bold text-primary">
                                                    {m.nombre}
                                                    {m.completada && <span className="ms-2 badge bg-success align-middle" style={{ fontSize: '0.6rem' }}>COMPLETADA ${m.ultima_fecha_trabajada}</span>}
                                                </h5>
                                                <i className="bi bi-chevron-right text-muted"></i>
                                            </div>
                                            <div className="text-muted small mt-2">
                                                N: {m.calleNorte} | S: {m.calleSur} <br />
                                                E: {m.calleEste} | O: {m.calleOeste}
                                            </div>
                                            <div className="mt-3">
                                                <span className="badge bg-primary rounded-pill">{m.edificios?.length || 0} Edificios</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                        {!isPublicador && (
                            <div className="col-12 mt-4 text-center">
                                <button
                                    className="btn btn-outline-primary rounded-pill px-4 fw-bold shadow-sm"
                                    onClick={async () => {
                                        try {
                                            const nuevaFecha = new Date().toISOString();
                                            const nuevasFechas = tActual.fechasTrabajado ? [...tActual.fechasTrabajado, nuevaFecha] : [nuevaFecha];

                                            const res = await fetchConCsrf(`${api}/territorios/editar/${tActual.id}`, {
                                                method: 'PUT',
                                                headers: { 'Content-Type': 'application/json' },
                                                credentials: 'include',
                                                body: JSON.stringify({
                                                    ...tActual,
                                                    ultimaFechaTrabajada: nuevaFecha,
                                                    fechasTrabajado: nuevasFechas
                                                })
                                            });
                                            if (res.ok) {
                                                Toast.fire({ icon: 'success', title: 'Territorio actualizado' });
                                                await cargarPaginaTerritorios(paginaTerritorios, false);
                                            }
                                        } catch {
                                            Toast.fire({ icon: 'error', title: 'Error al actualizar territorio' });
                                        }
                                    }}
                                >
                                    <i className="bi bi-calendar-check me-2"></i>Marcar Territorio como Trabajado Hoy
                                </button>
                            </div>
                        )}
                    </div>
                )
            }

            {/* VISTA 3: EDIFICIOS */}
{
    vistaActual === 'edificios' && mActual && (() => {
        const edificiosPorCalle = mActual.edificios
            ? Object.entries(
                mActual.edificios.reduce((grupos, edificio) => {
                    const dir = (edificio.direccion || '').trim();
                    const match = dir.match(/^(.*?)\s+(\d+.*)$/);
                    const calle = match ? match[1] : 'Otras direcciones';
                    if (!grupos[calle]) grupos[calle] = [];
                    grupos[calle].push(edificio);
                    return grupos;
                }, {})
            ).map(([calle, lista]) => ({
                calle,
                edificios: [...lista].sort((a, b) =>
                    (a.direccion || '').localeCompare(b.direccion || '', 'es', { numeric: true })
                )
            }))
            : [];

        return (
            <div className="row g-3">
                {!isPublicador && (
                    <div className="col-12 mb-2 d-flex justify-content-end">
                        <button
                            className={`btn ${mActual.completada ? 'btn-outline-success bg-body' : 'btn-success text-white'} fw-bold shadow-sm rounded-pill px-4`}
                            onClick={async () => {
                                const nuevoEstado = !mActual.completada;
                                try {
                                    const res = await fetchConCsrf(`${api}/manzanas/editar/${mActual.id}`, {
                                        method: 'PUT',
                                        headers: { 'Content-Type': 'application/json' },
                                        credentials: 'include',
                                        body: JSON.stringify({
                                            ...mActual,
                                            completada: nuevoEstado,
                                            ultimaFechaTrabajada: nuevoEstado ? new Date().toISOString() : null
                                        })
                                    });
                                    if (res.ok) {
                                        Toast.fire({ icon: 'success', title: nuevoEstado ? 'Manzana completada' : 'Manzana reabierta' });
                                        const territoriosActualizados = await cargarPaginaTerritorios(paginaTerritorios, false);
                                        const tNew = territoriosActualizados.find(t => t.id === tActual.id);
                                        if (tNew) {
                                            const mNew = tNew.manzanas.find(m => m.id === mActual.id);
                                            if (mNew) setManzanaSel(mNew);
                                        }
                                    }
                                } catch {
                                    Toast.fire({ icon: 'error', title: 'Error al actualizar manzana' });
                                }
                            }}
                        >
                            {mActual.completada ? (
                                <><i className="bi bi-check-circle-fill me-2"></i>Manzana Completada</>
                            ) : (
                                <><i className="bi bi-check-circle me-2"></i>Marcar Manzana como Terminada</>
                            )}
                        </button>
                    </div>
                )}

                {edificiosPorCalle.length === 0 ? (
                    <div className="col-12 text-center text-muted py-5">Esta manzana no tiene edificios.</div>
                ) : (
                    edificiosPorCalle.map(({ calle, edificios }) => (
                        <div className="col-12 mb-3" key={calle}>
                            <div className="d-flex align-items-center mb-2 pb-1 border-bottom">
                                <h6 className="fw-bold text-uppercase text-secondary m-0">
                                    <i className="bi bi-signpost-split me-2 text-primary"></i>
                                    {calle}
                                </h6>
                                <span className="badge bg-secondary-subtle text-secondary ms-2">
                                    {edificios.length}
                                </span>
                            </div>

                            <div className="row g-3">
                                {edificios.map(e => {
                                    const esNegocio = (e.categoria || '').toLowerCase().includes('negocio');
                                    const total = e.departamentos?.length || 0;
                                    const trabajados = e.departamentos?.filter(d => d.estado && d.estado !== 'No visitado').length || 0;
                                    const efectivos = e.departamentos?.filter(d => d.estado === 'Atendió').length || 0;
                                    const progreso = total === 0 ? 0 : Math.round((trabajados / total) * 100);
                                    const efectividad = total === 0 ? 0 : Math.round((efectivos / total) * 100);
                                    const esNoTocar = e.noTocar === true || e.tocar === false || e.categoria?.toLowerCase() === 'no tocar';

                                    return (
                                        <div className="col-12 col-lg-6" key={e.id}>
                                            <div
                                                className={`card h-100 shadow-sm ${esNoTocar ? 'border-0 border-start border-danger border-4' : 'border-0'}`}
                                                onClick={() => !esNegocio && irAPortero(e)}
                                                style={{ cursor: esNegocio ? 'default' : 'pointer' }}
                                            >
                                                <div className="card-body">
                                                    <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                                                        <h5 className="fw-bold m-0">{e.direccion}</h5>
                                                        <div className="d-flex flex-wrap justify-content-end gap-1">
                                                            {esNoTocar && (
                                                                <span className="badge bg-danger">
                                                                    <i className="bi bi-slash-circle-fill me-1"></i>NO TOCAR
                                                                </span>
                                                            )}
                                                            {e.categoria && e.categoria.toLowerCase() !== 'no tocar' && (
                                                                <span className="badge bg-secondary">{e.categoria}</span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {esNegocio ? (
                                                        <div className="text-muted small">
                                                            <i className="bi bi-shop me-1"></i> Sin timbres / departamentos
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <div className="text-muted small mb-3">
                                                                <i className="bi bi-bell me-1"></i> {total} timbres en total
                                                            </div>
                                                            <div className="progress" style={{ height: '8px' }}>
                                                                <div className="progress-bar bg-success" style={{ width: `${progreso}%` }}></div>
                                                            </div>
                                                            <div className="d-flex justify-content-between small fw-bold mt-2">
                                                                <span className="text-warning text-darken"><i className="bi bi-star-fill me-1"></i>{efectividad}% Efectividad</span>
                                                                <span className="text-success">{progreso}% Cubierto</span>
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))
                )}
            </div>
        );
    })()
}


            {/* VISTA 4: PORTERO ELÉCTRICO */}
            {
                vistaActual === 'portero' && eActual && (
                    <div className="card border-0 shadow-sm bg-body-tertiary">
                        <div className="card-body">
                            <div className="alert alert-info text-center fw-bold shadow-sm">
                                <i className="bi bi-door-open me-2"></i> Portero Eléctrico de {eActual.direccion}
                            </div>

                            <div className="row g-2 justify-content-center mt-4">
                                {[...(eActual.departamentos || [])]
                                    .sort(ordenarPortero)
                                    .map(dpto => {
                                        let btnClass = "btn-light border shadow-sm";
                                        let icon = "bi-bell";
                                        if (!dpto.tocar) {
                                            btnClass = "btn-danger text-white shadow";
                                            icon = "bi-slash-circle";
                                        } else if (dpto.estado === 'Atendió') {
                                            btnClass = "btn-success text-white shadow-sm";
                                            icon = "bi-check-circle";
                                        } else if (dpto.estado === 'Revisita') {
                                            btnClass = "btn-warning text-dark shadow-sm";
                                            icon = "bi-arrow-repeat";
                                        } else if (dpto.estado === 'No Atendió' || dpto.estado === 'No en casa' || dpto.estado === 'Ocupado') {
                                            btnClass = "btn-secondary text-white shadow-sm";
                                            icon = "bi-house-x";
                                        }

                                        return <DptoButton key={dpto.id} dpto={dpto} btnClass={btnClass} icon={icon} abrirMenuDpto={abrirMenuDpto} />;
                                    })}
                            </div>
                        </div>
                    </div>
                )
            }

            {/* VISTA 5: ESTADISTICAS */}
            {
                vistaActual === 'estadisticas' && (
                    <div className="card border-0 shadow-sm mb-4">
                        <div className="card-header bg-primary text-white d-flex justify-content-between align-items-center">
                            <h5 className="m-0 fw-bold"><i className="bi bi-graph-up me-2"></i>Cobertura por Territorios</h5>
                        </div>
                        <div className="card-body p-0">
                            <div className="table-responsive">
                                <table className="table table-hover align-middle m-0">
                                    <thead className="table-light">
                                        <tr>
                                            <th className="fw-bold text-body-secondary">Territorio</th>
                                            <th className="fw-bold text-body-secondary">Manzanas Completadas</th>
                                            <th className="fw-bold text-body-secondary">Última vez trabajado</th>
                                            <th className="fw-bold text-body-secondary">Historial de fechas</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {territorios.sort((a, b) => parseInt(a.numero || 0) - parseInt(b.numero || 0)).map(t => {
                                            const totalManzanas = t.manzanas?.length || 0;
                                            const completadas = t.manzanas?.filter(m => m.completada).length || 0;
                                            const progreso = totalManzanas === 0 ? 0 : Math.round((completadas / totalManzanas) * 100);

                                            // Últimas 3 fechas
                                            const historial = t.fechasTrabajado ? [...t.fechasTrabajado].sort((a, b) => new Date(b) - new Date(a)).slice(0, 3) : [];

                                            return (
                                                <tr key={t.id}>
                                                    <td className="fw-bold text-primary">Territorio {t.numero}</td>
                                                    <td>
                                                        <div className="d-flex align-items-center">
                                                            <span className="me-2 fw-semibold" style={{ minWidth: '40px' }}>{completadas}/{totalManzanas}</span>
                                                            <div className="progress flex-grow-1" style={{ height: '8px', maxWidth: '100px' }}>
                                                                <div className={`progress-bar ${progreso === 100 ? 'bg-success' : 'bg-primary'}`} style={{ width: `${progreso}%` }}></div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        {t.ultimaFechaTrabajada ? (
                                                            <span className="badge bg-body-tertiary text-body border">
                                                                <i className="bi bi-calendar-check me-1"></i>
                                                                {new Date(t.ultimaFechaTrabajada).toLocaleDateString()}
                                                            </span>
                                                        ) : <span className="text-muted small">Nunca</span>}
                                                    </td>
                                                    <td>
                                                        {historial.length > 0 ? (
                                                            <div className="d-flex flex-wrap gap-1">
                                                                {historial.map((f, i) => (
                                                                    <span key={i} className="badge bg-secondary" style={{ fontSize: '0.7rem' }}>
                                                                        {new Date(f).toLocaleDateString()}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        ) : <span className="text-muted small">-</span>}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )
            }

            {
                mapaViewer && (
                    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                        <div style={{ position: 'relative', maxWidth: '95%', maxHeight: '95%' }}>
                            <button onClick={() => setMapaViewer(null)} className="btn btn-danger position-absolute shadow" style={{ top: '-15px', right: '-15px', borderRadius: '50%', width: '40px', height: '40px', padding: 0, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                                <i className="bi bi-x-lg"></i>
                            </button>
                            <img src={mapaViewer} alt="Mapa del Territorio" className="img-fluid rounded shadow-lg" style={{ maxHeight: '90vh', objectFit: 'contain' }} />
                        </div>
                    </div>
                )
            }
        </div >
    );
};

export default PredicacionEdificios;
