import React, { useState, useEffect, useContext } from 'react';
import Swal from 'sweetalert2';
import { fetchConCsrf } from '../utils/csrf';
import { NumerosContext } from '../context/NumerosContext';

const MisRevisitas = () => {
    const { setTerritorios } = useContext(NumerosContext);
    const [revisitas, setRevisitas] = useState([]);
    const [loading, setLoading] = useState(true);
    const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
    const usuarioId = localStorage.getItem('usuarioId');

    const fetchData = async () => {
        setLoading(true);
        if (!usuarioId) {
            setLoading(false);
            return;
        }
        try {
            const res = await fetch(`${api}/territorios/traer?page=0&size=100`);
            if (res.ok) {
                const data = await res.json();
                const territorios = Array.isArray(data) ? data : (data.content || []);
                let misRev = [];
                territorios.forEach(t => {
                    t.manzanas?.forEach(m => {
                        m.edificios?.forEach(e => {
                            e.departamentos?.forEach(d => {
                                if (d.estado === 'Revisita' && String(d.idPublicador) === String(usuarioId)) {
                                    misRev.push({
                                        ...d,
                                        direccionEdificio: e.direccion || 'Edificio sin dirección'
                                    });
                                }
                            });
                        });
                    });
                });
                setRevisitas(misRev);
            }
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [usuarioId]);

    // Sincroniza también la caché global de territorios si ya estaba cargada
    const sincronizarCacheTerritorios = (dptoId, cambios) => {
        if (!setTerritorios) return;
        setTerritorios(prev => {
            if (!Array.isArray(prev) || prev.length === 0) return prev;
            return prev.map(t => ({
                ...t,
                manzanas: t.manzanas?.map(m => ({
                    ...m,
                    edificios: m.edificios?.map(e => ({
                        ...e,
                        departamentos: e.departamentos?.map(d =>
                            d.id === dptoId ? { ...d, ...cambios } : d
                        )
                    }))
                }))
            }));
        });
    };

    const editarObservaciones = async (dpto) => {
        const { value: observaciones } = await Swal.fire({
            title: 'Editar Observaciones',
            input: 'textarea',
            inputValue: dpto.observaciones || '',
            inputPlaceholder: 'Ej: Se llama Juan...',
            showCancelButton: true,
            confirmButtonText: 'Guardar',
            cancelButtonText: 'Cancelar'
        });

        if (observaciones !== undefined && observaciones !== dpto.observaciones) {
            const { direccionEdificio, ...dptoPayload } = dpto;
            try {
                const res = await fetchConCsrf(`${api}/departamentos/editar/${dpto.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...dptoPayload, observaciones })
                });
                if (res.ok) {
                    setRevisitas(prev =>
                        prev.map(r => (r.id === dpto.id ? { ...r, observaciones } : r))
                    );
                    sincronizarCacheTerritorios(dpto.id, { observaciones });
                    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Guardado', showConfirmButton: false, timer: 2000 });
                } else {
                    Swal.fire('Error', 'No se pudo guardar', 'error');
                }
            } catch (e) {
                Swal.fire('Error', 'No se pudo guardar', 'error');
            }
        }
    };

    const quitarRevisita = async (dpto) => {
        const confirm = await Swal.fire({
            title: '¿Ya no es revisita?',
            text: 'Pasará al estado "Atendió" y dejará de verse en esta lista.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, quitar',
            cancelButtonText: 'Cancelar'
        });

        if (confirm.isConfirmed) {
            const { direccionEdificio, ...dptoPayload } = dpto;
            try {
                const res = await fetchConCsrf(`${api}/departamentos/editar/${dpto.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...dptoPayload, estado: 'Atendió', observaciones: '' })
                });
                if (res.ok) {
                    setRevisitas(prev => prev.filter(r => r.id !== dpto.id));
                    sincronizarCacheTerritorios(dpto.id, { estado: 'Atendió', observaciones: '' });
                    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Actualizado', showConfirmButton: false, timer: 2000 });
                } else {
                    Swal.fire('Error', 'No se pudo actualizar', 'error');
                }
            } catch (e) {
                Swal.fire('Error', 'No se pudo actualizar', 'error');
            }
        }
    };

    if (loading) return <div className="text-center mt-5"><div className="spinner-border text-primary" role="status"></div></div>;

    if (!usuarioId) {
        return (
            <div className="container mt-5 text-center">
                <div className="alert alert-warning">
                    Por favor cierra sesión y vuelve a iniciarla para que el sistema reconozca tu usuario y pueda mostrarte tus revisitas.
                </div>
            </div>
        );
    }

    return (
        <div className="container mt-4 mb-5">
            <h2 className="h4 text-primary fw-bold mb-4">
                <i className="bi bi-star-fill text-warning me-2"></i>Mis Revisitas
            </h2>

            {revisitas.length === 0 ? (
                <div className="alert alert-light text-center border py-5 text-muted shadow-sm rounded-4">
                    <i className="bi bi-journal-x fs-1 d-block mb-3 opacity-50"></i>
                    No tienes revisitas anotadas actualmente.
                    <br /><small>Cuando estés predicando, marca un timbre como "Revisita" para que aparezca aquí.</small>
                </div>
            ) : (
                <div className="row g-3">
                    {revisitas.map(r => (
                        <div className="col-12 col-md-6 col-lg-4" key={r.id}>
                            <div className="card h-100 border-0 shadow-sm rounded-4">
                                <div className="card-header bg-info bg-opacity-10 border-bottom-0 pt-3 pb-2 d-flex justify-content-between align-items-center rounded-top-4">
                                    <div>
                                        <h5 className="fw-bold m-0 text-body">
                                            <i className="bi bi-building me-2"></i>
                                            {r.direccionEdificio}
                                        </h5>
                                        <div className="text-muted small mt-1">
                                            <i className="bi bi-door-closed me-1"></i> Piso {r.piso} - Dpto {r.letra}
                                        </div>
                                    </div>
                                    <span className="badge bg-body text-body border shadow-sm">
                                        {new Date(r.ultimaFechaTrabajada).toLocaleDateString()}
                                    </span>
                                </div>
                                <div className="card-body">
                                    <p className="text-muted small mb-3">
                                        <em>"{r.observaciones || 'Sin observaciones'}"</em>
                                    </p>
                                    <div className="d-flex gap-2">
                                        <button className="btn btn-sm btn-outline-primary w-100 rounded-pill fw-bold" onClick={() => editarObservaciones(r)}>
                                            <i className="bi bi-pencil me-1"></i> Editar Notas
                                        </button>
                                        <button className="btn btn-sm btn-outline-secondary w-100 rounded-pill fw-bold" onClick={() => quitarRevisita(r)}>
                                            <i className="bi bi-check2-all me-1"></i> Quitar
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default MisRevisitas;