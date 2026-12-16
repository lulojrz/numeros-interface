import React, { useState, useEffect, useCallback } from 'react';
import Swal from 'sweetalert2';
import { exportarS13 } from '../utils/exportS13';
import { obtenerConflictoAsignacion, obtenerEstadoAsignacion } from '../utils/territorioAsignaciones';
import { fetchConCsrf } from '../utils/csrf';
import { TAMANO_PAGINA_TERRITORIOS, traerPaginaTerritorios, traerTodosLosTerritorios } from '../utils/territorios';
import { traerTodosLosUsuarios } from '../utils/usuarios';
import imageCompression from 'browser-image-compression';

const GestionEdificios = () => {
    const [territorios, setTerritorios] = useState([]);
    const [usuarios, setUsuarios] = useState([]);
    const [loading, setLoading] = useState(true);
    const [paginaTerritorios, setPaginaTerritorios] = useState(0);
    const [hayMasTerritorios, setHayMasTerritorios] = useState(false);
    const [exportandoS13, setExportandoS13] = useState(false);

    const [territorioSeleccionado, setTerritorioSeleccionado] = useState(null);
    const [manzanaSeleccionada, setManzanaSeleccionada] = useState(null);
    const [edificioSeleccionado, setEdificioSeleccionado] = useState(null);

    const [mapaViewer, setMapaViewer] = useState(null);
    const [busquedaTerritorio, setBusquedaTerritorio] = useState('');

    const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
    const Toast = Swal.mixin({
        toast: true, position: 'top-end', showConfirmButton: false, timer: 3000, timerProgressBar: true
    });

    // 1. Cargar todos los usuarios una sola vez al montar el componente
    useEffect(() => {
        let activo = true;
        traerTodosLosUsuarios(api)
            .then(lista => {
                if (activo) setUsuarios(Array.isArray(lista) ? lista : []);
            })
            .catch(error => {
                console.error("Error cargando usuarios:", error);
            });
        return () => {
            activo = false;
        };
    }, [api]);

    // 2. Cargar/recargar únicamente la página actual de territorios
    const fetchData = useCallback(async (pagina = paginaTerritorios) => {
        setLoading(true);
        try {
            const territoriosPagina = await traerPaginaTerritorios(api, pagina);
            if (territoriosPagina.length === 0 && pagina > 0) {
                setPaginaTerritorios(pagina - 1);
            } else {
                setTerritorios(territoriosPagina);
                setHayMasTerritorios(territoriosPagina.length === TAMANO_PAGINA_TERRITORIOS);
            }
        } catch (error) {
            console.error("Error cargando datos:", error);
            await Swal.fire({
                icon: 'error',
                title: 'No se pudieron cargar los datos',
                text: error.message || 'Intenta nuevamente.'
            });
        } finally {
            setLoading(false);
        }
    }, [api, paginaTerritorios]);

    const handleExportarS13 = async () => {
        if (exportandoS13) return;
        setExportandoS13(true);
        try {
            const todosLosTerritorios = await traerTodosLosTerritorios(api);
            await exportarS13(todosLosTerritorios);
        } catch (error) {
            console.error('Error al generar el registro S-13:', error);
            await Swal.fire({
                icon: 'error',
                title: 'No se pudo generar el PDF',
                text: error.message || 'No se encontraron asignaciones para incluir.'
            });
        } finally {
            setExportandoS13(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const agregarTerritorio = async () => {
        const { value: formValues } = await Swal.fire({
            title: 'Nuevo Territorio (Edificios)',
            html: `
                <input id="swal-num" class="swal2-input" placeholder="Número o Nombre (Ej: 15)">
                <div class="mt-3 text-start" style="width: 80%; margin: 0 auto;">
                    <label class="form-label text-muted small mb-1">Imagen del mapa (Opcional)</label>
                    <input type="file" id="swal-img-file" class="form-control" accept="image/*">
                </div>
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'Crear',
            preConfirm: () => {
                const numero = document.getElementById('swal-num').value.trim();
                const fileInput = document.getElementById('swal-img-file');

                if (!numero) {
                    Swal.showValidationMessage('El número de territorio es obligatorio');
                    return false;
                }

                let imagenFile = null;
                if (fileInput.files.length > 0) {
                    const file = fileInput.files[0];
                    if (file.size > 10 * 1024 * 1024) {
                        Swal.showValidationMessage('La imagen es muy pesada (Máximo 10MB)');
                        return false;
                    }
                    imagenFile = file;
                }

                return { numero, imagenFile };
            }
        });

        if (formValues && formValues.numero) {
            try {
                const formData = new FormData();
                formData.append('territorio', JSON.stringify({ numero: formValues.numero }));

                if (formValues.imagenFile) {
                    const opciones = {
                        maxSizeMB: 0.4,
                        maxWidthOrHeight: 1600,
                        useWebWorker: true,
                        fileType: 'image/webp'
                    };
                    const imagenOptimizada = await imageCompression(formValues.imagenFile, opciones);
                    formData.append('imagen', imagenOptimizada, 'mapa.webp');
                }

                const res = await fetchConCsrf(`${api}/territorios/agregar`, {
                    method: 'POST',
                    body: formData
                });

                if (res.ok) {
                    Toast.fire({ icon: 'success', title: 'Territorio creado' });
                    fetchData();
                } else {
                    const errorText = await res.text();
                    console.error("Detalle error backend:", errorText);
                    throw new Error(errorText || "Error backend");
                }
            } catch (e) {
                Toast.fire({ icon: 'error', title: 'No se pudo crear el territorio' });
                console.error("Error al crear territorio:", e);
            }
        }
    };

    const editarAsignacion = async (territorio, asignadoAId) => {
        const usuarioAsignado = asignadoAId
            ? usuarios.find(u => Number(u.id) === Number(asignadoAId))
            : null;

        if (usuarioAsignado) {
            const conflicto = obtenerConflictoAsignacion(
                territorio,
                usuarioAsignado.id,
                new Date(),
                new Date(8640000000000000)
            );
            if (conflicto) {
                Toast.fire({
                    icon: 'error',
                    title: 'Territorio ya asignado',
                    text: `Ya está asignado a ${[conflicto.nombre, conflicto.apellido].filter(Boolean).join(' ')}.`
                });
                return;
            }
        }

        const updated = { ...territorio, asignadoA: usuarioAsignado || null };
        try {
            const res = await fetchConCsrf(`${api}/territorios/editar/${territorio.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updated)
            });
            if (res.ok) {
                Toast.fire({
                    icon: 'success',
                    title: usuarioAsignado ? 'Asignación actualizada' : 'Territorio liberado'
                });
                fetchData();
            } else {
                const error = await res.text();
                Toast.fire({ icon: 'error', title: 'No se pudo actualizar la asignación', text: error });
            }
        } catch (e) {
            Toast.fire({ icon: 'error', title: 'Error al actualizar' });
        }
    };

    const agregarManzana = async (territorioId) => {
        const { value: formValues } = await Swal.fire({
            title: 'Nueva Manzana',
            html: `
                <input id="swal-nombre" class="swal2-input" placeholder="Nombre (Ej: Manzana 1)">
                <input id="swal-norte" class="swal2-input" placeholder="Calle Norte">
                <input id="swal-sur" class="swal2-input" placeholder="Calle Sur">
                <input id="swal-este" class="swal2-input" placeholder="Calle Este">
                <input id="swal-oeste" class="swal2-input" placeholder="Calle Oeste">
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'Crear',
            preConfirm: () => {
                return {
                    nombre: document.getElementById('swal-nombre').value,
                    calleNorte: document.getElementById('swal-norte').value,
                    calleSur: document.getElementById('swal-sur').value,
                    calleEste: document.getElementById('swal-este').value,
                    calleOeste: document.getElementById('swal-oeste').value,
                    territorio: { id: territorioId }
                };
            }
        });
        if (formValues && formValues.nombre) {
            try {
                const res = await fetchConCsrf(`${api}/manzanas/agregar`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formValues)
                });
                if (res.ok) {
                    Toast.fire({ icon: 'success', title: 'Manzana creada' });
                    fetchData();
                }
            } catch (e) { }
        }
    };

    const borrarManzana = async (id) => {
        if (confirm("¿Seguro que deseas borrar esta manzana?")) {
            try {
                const res = await fetchConCsrf(`${api}/manzanas/borrar/${id}`, { method: 'DELETE' });
                if (res.ok) {
                    Toast.fire({ icon: 'success', title: 'Manzana borrada' });
                    fetchData();
                }
            } catch (e) { }
        }
    };

    // Funciones para Edificios
    const agregarEdificio = async (manzanaId) => {
        const { value: formValues } = await Swal.fire({
            title: 'Nuevo Edificio',
            html: `
                <input id="swal-dir" class="swal2-input" placeholder="Dirección (Ej: Av. Cabildo 2040)">
                <select id="swal-cat" class="swal2-input">
                    <option value="Edificio">Edificio (con departamentos)</option>
                    <option value="Casa">Casa (Única)</option>
                    <option value="Negocio">Negocio / Local</option>
                    <option value="Telefónica">Solo Telefónica</option>
                    <option value="NO TOCAR">NO TOCAR</option>
                </select>
                <input id="swal-pisos" type="number" class="swal2-input" placeholder="Cantidad de Pisos (Ej: 10)">
                <input id="swal-dptos" type="number" class="swal2-input" placeholder="Timbres por Piso (Ej: 4)">
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'Crear y Autogenerar',
            preConfirm: () => {
                const dir = document.getElementById('swal-dir').value.trim();
                const cat = document.getElementById('swal-cat').value;
                const pisos = parseInt(document.getElementById('swal-pisos').value) || 1;
                const dptos = parseInt(document.getElementById('swal-dptos').value) || 1;

                if (!dir) {
                    Swal.showValidationMessage('La dirección es obligatoria');
                    return false;
                }

                const letras = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'];
                const departamentos = [];

                if (cat === 'Casa' || cat === 'Negocio') {
                    departamentos.push({ piso: "PB", letra: "-", estado: "No visitado", tocar: true });
                } else {
                    for (let p = 0; p <= pisos; p++) {
                        let pisoNombre = p === 0 ? "PB" : p.toString();
                        for (let d = 0; d < dptos; d++) {
                            let letraNombre = letras[d] || (d + 1).toString();
                            departamentos.push({
                                piso: pisoNombre,
                                letra: letraNombre,
                                estado: "No visitado",
                                tocar: true
                            });
                        }
                    }
                }

                return {
                    direccion: dir,
                    categoria: cat,
                    cantidadPisos: cat === 'Negocio' ? null : (cat === 'Casa' ? 1 : pisos),
                    departamentosPorPiso: cat === 'Negocio' ? null : (cat === 'Casa' ? 1 : dptos),
                    manzana: { id: manzanaId },
                    departamentos: departamentos
                };
            }
        });

        if (formValues && formValues.direccion) {
            Swal.fire({ title: 'Creando...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
            try {
                const res = await fetchConCsrf(`${api}/edificios/agregar`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formValues)
                });
                if (res.ok) {
                    Swal.fire('Éxito', 'Edificio y timbres creados', 'success');
                    fetchData();
                }
            } catch (e) {
                Swal.fire('Error', 'No se pudo crear', 'error');
            }
        }
    };

    const borrarEdificio = async (id) => {
        if (confirm("¿Borrar este edificio y todos sus timbres?")) {
            try {
                const res = await fetchConCsrf(`${api}/edificios/borrar/${id}`, { method: 'DELETE' });
                if (res.ok) {
                    Toast.fire({ icon: 'success', title: 'Borrado' });
                    setEdificioSeleccionado(null);
                    fetchData();
                }
            } catch (e) { }
        }
    };

    const agregarDptoManual = async (edificioId) => {
        const { value: formValues } = await Swal.fire({
            title: 'Agregar Timbre Manual',
            html: `
                <input id="swal-p" class="swal2-input" placeholder="Piso (Ej: PB, 1, Local)">
                <input id="swal-l" class="swal2-input" placeholder="Letra/Nombre (Ej: Portería)">
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: 'Agregar',
            preConfirm: () => {
                return {
                    piso: document.getElementById('swal-p').value,
                    letra: document.getElementById('swal-l').value,
                    estado: "No visitado",
                    tocar: true,
                    edificio: { id: edificioId }
                };
            }
        });
        if (formValues && formValues.piso) {
            try {
                const res = await fetchConCsrf(`${api}/departamentos/agregar`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formValues)
                });
                if (res.ok) fetchData();
            } catch (e) { }
        }
    };

    const borrarDpto = async (id) => {
        if (confirm("¿Borrar este timbre?")) {
            try {
                const res = await fetchConCsrf(`${api}/departamentos/borrar/${id}`, { method: 'DELETE' });
                if (res.ok) fetchData();
            } catch (e) { }
        }
    };

    if (loading) return <div className="text-center mt-5"><div className="spinner-border text-primary" role="status"></div></div>;

    const currentTerritorioFull = territorioSeleccionado ? territorios.find(t => t.id === territorioSeleccionado.id) : null;
    const estadoAsignacionTerritorio = currentTerritorioFull ? obtenerEstadoAsignacion(currentTerritorioFull) : null;
    const currentManzanaFull = currentTerritorioFull && manzanaSeleccionada ? currentTerritorioFull.manzanas.find(m => m.id === manzanaSeleccionada.id) : null;
    const currentEdificioFull = currentManzanaFull && edificioSeleccionado ? currentManzanaFull.edificios?.find(e => e.id === edificioSeleccionado.id) : null;

    const usuariosOrdenados = [...usuarios].sort((a, b) =>
        `${a.apellido || ''} ${a.nombre || ''}`.localeCompare(`${b.apellido || ''} ${b.nombre || ''}`, 'es')
    );

    // Agrupar edificios por calle y ordenar por altura (Opción 1)
    const edificiosPorCalle = currentManzanaFull?.edificios
        ? Object.entries(
            currentManzanaFull.edificios.reduce((grupos, edificio) => {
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
        <div className="mt-3">
            <div className="d-flex justify-content-between align-items-center mb-3">
                <h3 className="h5 text-primary m-0">Gestión de Territorios (Edificios)</h3>
                <button className="btn btn-outline-danger btn-sm fw-bold shadow-sm" onClick={handleExportarS13} disabled={exportandoS13}>
                    <i className="bi bi-file-earmark-pdf-fill me-2"></i>{exportandoS13 ? 'Generando PDF...' : 'Exportar S-13 (Registro)'}
                </button>
            </div>

            <div className="row g-4">
                {/* LISTA DE TERRITORIOS (Se oculta si entramos a una manzana) */}
                {!manzanaSeleccionada && (
                    <div className="col-12 col-md-5 col-lg-4">
                        <div className="card shadow-sm border-0 bg-body-tertiary">
                            <div className="card-header bg-transparent border-bottom-0 pt-3 pb-0 d-flex justify-content-between align-items-center">
                                <h5 className="fw-bold m-0">
                                    <i className="bi bi-map text-warning me-2"></i>
                                    Territorios <span className="badge bg-secondary-subtle text-body-emphasis ms-1">{territorios.length}</span>
                                </h5>
                                <button className="btn btn-sm btn-outline-success rounded-circle" onClick={agregarTerritorio} title="Agregar Territorio">
                                    <i className="bi bi-plus-lg"></i>
                                </button>
                            </div>
                            <div className="card-body">
                                {/* Buscador instantáneo en memoria */}
                                {territorios.length > 0 && (
                                    <div className="input-group input-group-sm mb-3">
                                        <span className="input-group-text bg-body border-end-0">
                                            <i className="bi bi-search text-muted"></i>
                                        </span>
                                        <input
                                            type="text"
                                            className="form-control bg-body border-start-0"
                                            placeholder="Buscar territorio o persona..."
                                            value={busquedaTerritorio}
                                            onChange={(e) => setBusquedaTerritorio(e.target.value)}
                                        />
                                        {busquedaTerritorio && (
                                            <button
                                                className="btn btn-outline-secondary border-start-0"
                                                type="button"
                                                onClick={() => setBusquedaTerritorio('')}
                                            >
                                                <i className="bi bi-x"></i>
                                            </button>
                                        )}
                                    </div>
                                )}

                                {territorios.length === 0 ? (
                                    <p className="text-muted small text-center">No hay territorios creados.</p>
                                ) : (
                                    <div
                                        className="list-group list-group-flush border-0 pe-1"
                                        style={{ maxHeight: '65vh', overflowY: 'auto' }}
                                    >
                                        {territorios
                                            .filter(t => {
                                                if (!busquedaTerritorio.trim()) return true;
                                                const q = busquedaTerritorio.toLowerCase();
                                                const estado = obtenerEstadoAsignacion(t);
                                                const asignado = estado
                                                    ? `${estado.usuario.nombre || ''} ${estado.usuario.apellido || ''}`.toLowerCase()
                                                    : 'sin asignar';
                                                return (
                                                    String(t.numero).toLowerCase().includes(q) ||
                                                    asignado.includes(q)
                                                );
                                            })
                                            .map(t => {
                                                const estadoAsignacion = obtenerEstadoAsignacion(t);
                                                return (
                                                    <button
                                                        key={t.id}
                                                        onClick={() => setTerritorioSeleccionado(t)}
                                                        className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center rounded-3 mb-1 border-0 ${territorioSeleccionado?.id === t.id ? 'active shadow-sm' : 'bg-body'}`}
                                                    >
                                                        <div>
                                                            <div className="fw-bold">Territorio {t.numero}</div>
                                                            <small className={territorioSeleccionado?.id === t.id ? 'text-white-50' : 'text-muted'}>
                                                                {t.manzanas?.length || 0} manzanas
                                                            </small>
                                                            <div className={`small mt-1 ${territorioSeleccionado?.id === t.id ? 'text-white-50' : estadoAsignacion ? 'text-primary' : 'text-muted'}`}>
                                                                <i className={`bi ${estadoAsignacion ? 'bi-person-check' : 'bi-person-dash'} me-1`}></i>
                                                                {estadoAsignacion
                                                                    ? `${estadoAsignacion.tipo === 'salida' ? 'Reservado para salida' : 'Asignado a'}: ${[estadoAsignacion.usuario.nombre, estadoAsignacion.usuario.apellido].filter(Boolean).join(' ')}`
                                                                    : 'Sin asignar'}
                                                            </div>
                                                        </div>
                                                        <i className="bi bi-chevron-right"></i>
                                                    </button>
                                                );
                                            })}
                                    </div>
                                )}

                                {(paginaTerritorios > 0 || hayMasTerritorios) && (
                                    <div className="d-flex justify-content-between align-items-center mt-3 pt-2 border-top">
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-secondary"
                                            disabled={paginaTerritorios === 0}
                                            onClick={() => setPaginaTerritorios(p => Math.max(0, p - 1))}
                                        >
                                            Anterior
                                        </button>
                                        <span className="small text-muted">Página {paginaTerritorios + 1}</span>
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-secondary"
                                            disabled={!hayMasTerritorios}
                                            onClick={() => setPaginaTerritorios(p => p + 1)}
                                        >
                                            Siguiente
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* DETALLE DEL TERRITORIO O MANZANA */}
                <div className={manzanaSeleccionada ? "col-12" : "col-12 col-md-7 col-lg-8"}>

                    {/* VISTA: EDIFICIO -> DEPARTAMENTOS */}
                    {edificioSeleccionado && currentEdificioFull ? (
                        <div className="card shadow-sm border-0 animate__animated animate__fadeIn">
                            <div className="card-header bg-body border-bottom-0 pt-4 pb-2 d-flex justify-content-between align-items-center">
                                <div>
                                    <button className="btn btn-sm btn-light me-3 rounded-pill" onClick={() => setEdificioSeleccionado(null)}>
                                        <i className="bi bi-arrow-left"></i> Volver a Edificios
                                    </button>
                                    <span className="h5 fw-bold mb-0 text-primary">{currentEdificioFull.direccion}</span>
                                    <span className="badge bg-secondary ms-2">{currentEdificioFull.categoria}</span>
                                </div>
                                <div>
                                    <button className="btn btn-success btn-sm rounded-pill shadow-sm me-2" onClick={() => agregarDptoManual(currentEdificioFull.id)}>
                                        <i className="bi bi-plus"></i> Timbre Manual
                                    </button>
                                </div>
                            </div>
                            <div className="card-body bg-body-tertiary">
                                <div className="row g-2">
                                    {(currentEdificioFull.departamentos || [])
                                        .sort((a, b) => {
                                            if (a.piso === 'PB') return -1;
                                            if (b.piso === 'PB') return 1;
                                            return a.piso.localeCompare(b.piso, undefined, { numeric: true }) || a.letra.localeCompare(b.letra);
                                        })
                                        .map(dpto => (
                                            <div className="col-4 col-sm-3 col-md-2" key={dpto.id}>
                                                <div className="card border-0 shadow-sm text-center position-relative">
                                                    <div className="card-body p-2">
                                                        <button className="btn btn-sm btn-link text-danger position-absolute" style={{ top: -5, right: -5, padding: 0 }} onClick={() => borrarDpto(dpto.id)}>
                                                            <i className="bi bi-x-circle-fill"></i>
                                                        </button>
                                                        <div className="fw-bold">{dpto.piso}-{dpto.letra}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                </div>
                            </div>
                        </div>
                    ) :

                        /* VISTA: MANZANA -> EDIFICIOS AGRUPADOS POR CALLE */
                        manzanaSeleccionada && currentManzanaFull ? (
                            <div className="card shadow-sm border-0 animate__animated animate__fadeIn">
                                <div className="card-header bg-body border-bottom-0 pt-4 pb-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                                    <div>
                                        <button className="btn btn-sm btn-light me-3 rounded-pill" onClick={() => setManzanaSeleccionada(null)}>
                                            <i className="bi bi-arrow-left"></i> Volver a Manzanas
                                        </button>
                                        <span className="h5 fw-bold mb-0 text-primary">{currentManzanaFull.nombre}</span>
                                        <span className="badge bg-secondary-subtle text-body-emphasis ms-2">
                                            {currentManzanaFull.edificios?.length || 0} direcciones
                                        </span>
                                    </div>
                                    <button className="btn btn-success btn-sm rounded-pill shadow-sm" onClick={() => agregarEdificio(currentManzanaFull.id)}>
                                        <i className="bi bi-plus-lg me-1"></i> Nuevo Edificio
                                    </button>
                                </div>
                                <div className="card-body bg-body-tertiary">
                                    {edificiosPorCalle.length === 0 ? (
                                        <div className="text-center py-4 text-muted">
                                            No hay edificios creados en esta manzana.
                                        </div>
                                    ) : (
                                        edificiosPorCalle.map(({ calle, edificios }) => (
                                            <div key={calle} className="mb-4">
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
                                                        return (
                                                            <div className="col-12 col-md-6 col-xl-4" key={e.id}>
                                                                <div className="card h-100 border-0 shadow-sm">
                                                                    <div className="card-body d-flex flex-column justify-content-between">
                                                                        <div>
                                                                            <div className="d-flex justify-content-between align-items-start">
                                                                                <h6 className="fw-bold mb-1">{e.direccion}</h6>
                                                                                <button className="btn btn-sm btn-link text-danger p-0" onClick={() => borrarEdificio(e.id)}>
                                                                                    <i className="bi bi-trash"></i>
                                                                                </button>
                                                                            </div>
                                                                            <span className="badge bg-secondary mb-2">{e.categoria}</span>
                                                                            {!esNegocio && (
                                                                                <div className="text-muted small mb-3">
                                                                                    {e.cantidadPisos ? `${e.cantidadPisos} pisos · ` : ''}
                                                                                    {e.departamentos?.length || 0} timbres configurados
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                        {!esNegocio && (
                                                                            <button className="btn btn-outline-primary btn-sm w-100 mt-2" onClick={() => setEdificioSeleccionado(e)}>
                                                                                <i className="bi bi-grid-3x3-gap me-1"></i> Editar Timbres
                                                                            </button>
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
                            </div>
                        ) :

                            /* VISTA: TERRITORIO -> MANZANAS */
                            currentTerritorioFull ? (
                                <div className="card shadow-sm border-0 animate__animated animate__fadeIn">
                                    <div className="card-body p-4">
                                        <div className="d-flex justify-content-between align-items-start mb-4 flex-wrap gap-2">
                                            <div>
                                                <h4 className="fw-bold text-primary m-0">Territorio {currentTerritorioFull.numero}</h4>
                                                <span className={`badge mt-2 ${estadoAsignacionTerritorio ? 'bg-primary' : 'bg-secondary'}`}>
                                                    <i className={`bi ${estadoAsignacionTerritorio ? 'bi-person-check' : 'bi-person-dash'} me-1`}></i>
                                                    {estadoAsignacionTerritorio
                                                        ? `${estadoAsignacionTerritorio.tipo === 'salida' ? 'Reservado para salida' : 'Asignado a'}: ${[estadoAsignacionTerritorio.usuario.nombre, estadoAsignacionTerritorio.usuario.apellido].filter(Boolean).join(' ')}`
                                                        : 'Sin asignar'}
                                                </span>
                                                {estadoAsignacionTerritorio?.tipo === 'salida' && (
                                                    <div className="small text-muted mt-1">
                                                        {new Date(estadoAsignacionTerritorio.asignacion.fechaAsignacion).toLocaleString('es-AR')}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Controles de Asignación y Mapa */}
                                        <div className="row g-3 mb-4 p-3 rounded-3 bg-body-tertiary border">
                                            <div className={currentTerritorioFull.imagen ? 'col-12 col-md-6' : 'col-12'}>
                                                <label className="form-label small fw-bold text-body-secondary mb-1">
                                                    <i className="bi bi-person-lines-fill me-1 text-primary"></i> Asignar / Cambiar Hermano
                                                </label>
                                                <select
                                                    className="form-select shadow-sm"
                                                    value={currentTerritorioFull.asignadoA?.id || ''}
                                                    onChange={(e) => editarAsignacion(currentTerritorioFull, e.target.value)}
                                                >
                                                    <option value="">— Sin asignar (Disponible) —</option>
                                                    {usuariosOrdenados.map((u) => (
                                                        <option key={u.id} value={u.id}>
                                                            {[u.apellido, u.nombre].filter(Boolean).join(', ') || u.usuario}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            {currentTerritorioFull.imagen && (
                                                <div className="col-12 col-md-6 d-flex align-items-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => setMapaViewer(currentTerritorioFull.imagen)}
                                                        className="btn btn-outline-info w-100 d-flex align-items-center justify-content-center shadow-sm bg-body py-2"
                                                    >
                                                        <i className="bi bi-image fs-5 me-2"></i>
                                                        <span className="fw-semibold">Ver Mapa del Territorio</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        <div className="d-flex justify-content-between align-items-center mb-3">
                                            <h5 className="fw-bold m-0"><i className="bi bi-grid-3x3 text-body-secondary me-2"></i>Manzanas</h5>
                                            <button className="btn btn-success btn-sm px-3 rounded-pill fw-semibold shadow-sm" onClick={() => agregarManzana(currentTerritorioFull.id)}>
                                                <i className="bi bi-plus-lg me-1"></i> Nueva Manzana
                                            </button>
                                        </div>

                                        {(!currentTerritorioFull.manzanas || currentTerritorioFull.manzanas.length === 0) ? (
                                            <div className="alert alert-light border text-center py-4 text-muted">
                                                <i className="bi bi-building fs-1 d-block mb-2 text-body-secondary opacity-50"></i>
                                                No hay manzanas creadas en este territorio.
                                            </div>
                                        ) : (
                                            <div className="row g-3">
                                                {currentTerritorioFull.manzanas.map(m => (
                                                    <div className="col-12 col-xl-6" key={m.id}>
                                                        <div className="card h-100 border bg-body rounded-3 shadow-sm position-relative">
                                                            <div className="card-body">
                                                                <div className="d-flex justify-content-between align-items-start mb-2">
                                                                    <h6 className="fw-bold text-primary m-0">{m.nombre}</h6>
                                                                    <button className="btn btn-link text-danger p-0" onClick={() => borrarManzana(m.id)}>
                                                                        <i className="bi bi-x-circle-fill fs-5"></i>
                                                                    </button>
                                                                </div>
                                                                <div className="text-muted small lh-sm mb-3">
                                                                    <div><span className="fw-semibold">Calles:</span> {m.calleNorte}, {m.calleSur}, {m.calleEste}, {m.calleOeste}</div>
                                                                </div>
                                                                <button className="btn btn-primary btn-sm w-100 fw-semibold" onClick={() => setManzanaSeleccionada(m)}>
                                                                    Gestionar Edificios ({m.edificios?.length || 0})
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="card shadow-sm border-0 h-100 bg-body-tertiary d-flex align-items-center justify-content-center py-5">
                                    <div className="text-center text-muted">
                                        <i className="bi bi-map fs-1 mb-3 d-block opacity-50"></i>
                                        <h5>Selecciona un territorio</h5>
                                    </div>
                                </div>
                            )}
                </div>
            </div>

            {mapaViewer && (
                <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                    <div style={{ position: 'relative', maxWidth: '95%', maxHeight: '95%' }}>
                        <button onClick={() => setMapaViewer(null)} className="btn btn-danger position-absolute shadow" style={{ top: '-15px', right: '-15px', borderRadius: '50%', width: '40px', height: '40px', padding: 0, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                            <i className="bi bi-x-lg"></i>
                        </button>
                        <img src={mapaViewer} alt="Mapa del Territorio" className="img-fluid rounded shadow-lg" style={{ maxHeight: '90vh', objectFit: 'contain' }} />
                    </div>
                </div>
            )}
        </div>
    );
};

export default GestionEdificios;