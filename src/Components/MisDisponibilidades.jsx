import React, { useState, useEffect, useCallback, useContext } from 'react';
import Swal from 'sweetalert2';
import Header from './Header';
import { fetchConCsrf } from '../utils/csrf';
import { NumerosContext } from '../context/NumerosContext';

const MisDisponibilidades = () => {
    const { currentUser } = useContext(NumerosContext);
    const usuarioId = currentUser?.id;
    const api = import.meta.env.VITE_API_URL;
    const [disponibilidades, setDisponibilidades] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorCarga, setErrorCarga] = useState('');

    const [diaSemana, setDiaSemana] = useState('Lunes');
    const [hora, setHora] = useState('10:00');

    const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

    const Toast = Swal.mixin({
        toast: true, position: 'top-end', showConfirmButton: false, timer: 2000, timerProgressBar: true
    });

    const fetchDisponibilidades = useCallback(async () => {
        if (!usuarioId) {
            setLoading(false);
            setErrorCarga('No se pudo identificar al usuario de la sesión.');
            return;
        }
        setLoading(true);
        setErrorCarga('');
        try {
            const res = await fetch(`${api}/disponibilidades/usuario/${usuarioId}`, { credentials: 'include' });
            if (!res.ok) {
                throw new Error(res.status === 403
                    ? 'No tienes permiso para consultar tus disponibilidades.'
                    : `No se pudieron cargar tus disponibilidades (HTTP ${res.status}).`);
            }
            const data = await res.json();
            if (!Array.isArray(data)) throw new Error('El backend devolvió una lista de disponibilidades inválida.');
            setDisponibilidades(data);
        } catch (error) {
            console.error(error);
            setErrorCarga(error.message || 'No se pudieron cargar tus disponibilidades.');
        } finally {
            setLoading(false);
        }
    }, [api, usuarioId]);

    useEffect(() => {
        fetchDisponibilidades();
    }, [fetchDisponibilidades]);

    const agregar = async (e) => {
        e.preventDefault();
        try {
            const res = await fetchConCsrf(`${api}/disponibilidades/agregar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    diaSemana,
                    hora,
                    usuario: { id: usuarioId }
                })
            });
            if (res.ok) {
                Toast.fire({ icon: 'success', title: 'Agregado' });
                fetchDisponibilidades();
            } else {
                Toast.fire({ icon: 'error', title: `No se pudo agregar (HTTP ${res.status})` });
            }
        } catch (e) {
            console.error(e);
            Toast.fire({ icon: 'error', title: e.message || 'Error de conexión al agregar' });
        }
    };

    const borrar = async (id) => {
        try {
            const res = await fetchConCsrf(`${api}/disponibilidades/borrar/${id}`, { method: 'DELETE', credentials: 'include' });
            if (res.ok) {
                Toast.fire({ icon: 'success', title: 'Borrado' });
                fetchDisponibilidades();
            } else {
                Toast.fire({ icon: 'error', title: `No se pudo borrar (HTTP ${res.status})` });
            }
        } catch (e) {
            console.error(e);
            Toast.fire({ icon: 'error', title: e.message || 'Error de conexión al borrar' });
        }
    };

    if (loading) {
        return (
            <>
                <Header />
                <main className="min-vh-100 bg-body-tertiary">
                    <div className="text-center mt-5" role="status"><div className="spinner-border text-primary" aria-hidden="true"></div><span className="visually-hidden">Cargando disponibilidades...</span></div>
                </main>
            </>
        );
    }

    return (
        <>
            <Header />
            <main className="min-vh-100 bg-body-tertiary">
                <div className="container mt-4 mb-5 py-1" style={{ maxWidth: '600px' }}>
                    <h2 className="h4 text-primary fw-bold mb-4">
                        <i className="bi bi-clock me-2"></i>Mis Días de Salida
                    </h2>
                    {errorCarga && (
                        <div className="alert alert-danger" role="alert">
                            <p className="mb-2">{errorCarga}</p>
                            <button type="button" className="btn btn-outline-danger btn-sm" onClick={fetchDisponibilidades}>
                                Reintentar
                            </button>
                        </div>
                    )}
                    <div className="card shadow-sm border-0 mb-4">
                        <div className="card-body">
                            <p className="text-muted small">Agrega los días y horarios fijos en los que puedes sacar salidas de predicación.</p>
                            <form onSubmit={agregar} className="row g-2 align-items-end">
                                <div className="col-12 col-sm-5">
                                    <label htmlFor="disponibilidadDia" className="form-label small fw-bold">Día</label>
                                    <select id="disponibilidadDia" className="form-select" value={diaSemana} onChange={e => setDiaSemana(e.target.value)}>
                                        {dias.map(d => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                </div>
                                <div className="col-12 col-sm-5">
                                    <label htmlFor="disponibilidadHora" className="form-label small fw-bold">Hora</label>
                                    <input id="disponibilidadHora" type="time" className="form-control" required value={hora} onChange={e => setHora(e.target.value)} />
                                </div>
                                <div className="col-12 col-sm-2">
                                    <button type="submit" className="btn btn-primary w-100 fw-bold" aria-label="Agregar disponibilidad">+</button>
                                </div>
                            </form>
                        </div>
                    </div>

                    <div className="list-group shadow-sm">
                        {disponibilidades.length === 0 ? (
                            <div className="list-group-item text-center text-muted py-4">No has agregado disponibilidades.</div>
                        ) : (
                            disponibilidades.map(d => (
                                <div key={d.id} className="list-group-item d-flex justify-content-between align-items-center py-3">
                                    <div>
                                        <h6 className="fw-bold mb-0">{d.diaSemana}s</h6>
                                        <span className="text-muted small"><i className="bi bi-clock me-1"></i>{d.hora} hs</span>
                                    </div>
                                    <button type="button" className="btn btn-sm btn-outline-danger" aria-label={`Eliminar disponibilidad de ${d.diaSemana} a las ${d.hora}`} onClick={() => borrar(d.id)}>
                                        <i className="bi bi-trash"></i>
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </main>
        </>
    );
};

export default MisDisponibilidades;
