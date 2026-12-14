import React, { useState, useEffect, useContext } from 'react';
import { NumerosContext } from '../context/NumerosContext';
import Loading from './Loading';

const TAMANO_PAGINA = 20;

const PorEliminar = () => {
    const { eliminarNumero } = useContext(NumerosContext);
    const [porEliminar, setPorEliminar] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorCarga, setErrorCarga] = useState('');
    const [pagina, setPagina] = useState(0);
    const [totalPaginas, setTotalPaginas] = useState(0);
    const [totalElementos, setTotalElementos] = useState(0);
    const [recargarTrigger, setRecargarTrigger] = useState(0);

    const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

    useEffect(() => {
        let activo = true;

        const cargarPorEliminar = async () => {
            setLoading(true);
            setErrorCarga('');
            try {
                const res = await fetch(
                    `${api}/api/numeros/por-eliminar?page=${pagina}&size=${TAMANO_PAGINA}`
                );
                if (!res.ok) {
                    throw new Error(res.status === 403
                        ? 'No tienes permiso para consultar los números por eliminar.'
                        : `No se pudieron cargar los números (HTTP ${res.status}).`);
                }

                const data = await res.json();
                const lista = Array.isArray(data) ? data : data?.content;
                if (!Array.isArray(lista)) throw new Error('El backend devolvió una lista de números inválida.');
                if (!activo) return;
                setPorEliminar(lista);
                setTotalPaginas(data.totalPages ?? (lista.length > 0 ? 1 : 0));
                setTotalElementos(data.totalElements ?? lista.length);
            } catch (e) {
                console.error('Error al cargar números por eliminar:', e);
                if (activo) setErrorCarga(e.message || 'No se pudieron cargar los números.');
            } finally {
                if (activo) setLoading(false);
            }
        };

        cargarPorEliminar();
        return () => {
            activo = false;
        };
    }, [api, pagina, recargarTrigger]);

    const handleEliminar = async (id) => {
        await eliminarNumero(id);
        setTotalElementos(prev => Math.max(0, prev - 1));
        setPorEliminar(prev => {
            const nuevaLista = prev.filter(n => n.id !== id);
            if (nuevaLista.length === 0 && pagina > 0) {
                setPagina(p => p - 1);
            } else if (nuevaLista.length === 0 && totalElementos > 1) {
                setRecargarTrigger(t => t + 1);
            }
            return nuevaLista;
        });
    };

    if (loading) return <Loading />;
    if (errorCarga) {
        return (
            <div className="alert alert-danger mt-4" role="alert">
                <p className="mb-2">{errorCarga}</p>
                <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setRecargarTrigger(trigger => trigger + 1)}>
                    Reintentar
                </button>
            </div>
        );
    }

    return (
        <div className="mt-4">
            <div className="alert alert-warning d-flex align-items-center" role="alert">
                <i className="bi bi-exclamation-triangle-fill me-2 fs-4"></i>
                <div>
                    <strong>¡Atención!</strong> Estos números están marcados para no ser tocados (tocar: false) y deberían ser revisados o eliminados.
                </div>
            </div>
            {porEliminar.length === 0 ? (
                <p className="text-muted">No hay números marcados por eliminar.</p>
            ) : (
                <>
                    {/* Vista Desktop */}
                    <div className="table-responsive d-none d-md-block">
                        <table className="table table-hover">
                            <thead>
                                <tr>
                                    <th>Número</th>
                                    <th>Dirección</th>
                                    <th>Territorio</th>
                                    <th>Edificio</th>
                                    <th>Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                {porEliminar.map(num => (
                                    <tr key={num.id}>
                                        <td className="fw-bold">{num.numero}</td>
                                        <td>{num.direccion}</td>
                                        <td>{num.territorio}</td>
                                        <td>{num.edificio}</td>
                                        <td>
                                            <button
                                                className="btn btn-danger btn-sm"
                                                onClick={() => handleEliminar(num.id)}
                                            >
                                                <i className="bi bi-trash"></i> Eliminar
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Vista Mobile */}
                    <div className="d-md-none">
                        {porEliminar.map(num => (
                            <div key={num.id} className="card shadow-sm mb-3 border-0 rounded-3 border-start border-danger border-4">
                                <div className="card-body">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <h5 className="card-title text-danger fw-bold mb-0">{num.numero}</h5>
                                        <span className="badge bg-body-tertiary text-body border">Terr: {num.territorio}</span>
                                    </div>
                                    <p className="card-text mb-1 text-muted small">
                                        <strong>Dirección:</strong> {num.direccion}
                                    </p>
                                    <p className="card-text mb-3 text-muted small">
                                        <strong>Edificio:</strong> {num.edificio}
                                    </p>
                                    <button
                                        className="btn btn-outline-danger btn-sm w-100 fw-semibold"
                                        onClick={() => handleEliminar(num.id)}
                                    >
                                        <i className="bi bi-trash"></i> Eliminar
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Controles de paginación */}
                    {totalPaginas > 1 && (
                        <div className="d-flex justify-content-between align-items-center mt-3 pt-2 border-top">
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={pagina === 0}
                                onClick={() => setPagina(p => Math.max(0, p - 1))}
                            >
                                Anterior
                            </button>
                            <span className="small text-muted">
                                Página {pagina + 1} de {totalPaginas} ({totalElementos} registros)
                            </span>
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={pagina + 1 >= totalPaginas}
                                onClick={() => setPagina(p => p + 1)}
                            >
                                Siguiente
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default PorEliminar;