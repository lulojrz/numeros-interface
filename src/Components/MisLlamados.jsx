import React, { useState, useEffect } from 'react';
import Loading from './Loading';

const TAMANO_PAGINA = 20;

const MisLlamados = () => {
    const [misLlamados, setMisLlamados] = useState([]);
    const [loading, setLoading] = useState(true);
    const [pagina, setPagina] = useState(0);
    const [totalPaginas, setTotalPaginas] = useState(0);
    const [totalElementos, setTotalElementos] = useState(0);

    const loggedInUsername = localStorage.getItem('usuario');
    const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

    useEffect(() => {
        if (!loggedInUsername) {
            setLoading(false);
            return;
        }
        let activo = true;

        const cargarMisLlamados = async () => {
            setLoading(true);
            try {
                const res = await fetch(
                    `${api}/api/numeros/mis-llamados?usuario=${encodeURIComponent(loggedInUsername)}&page=${pagina}&size=${TAMANO_PAGINA}`
                );
                if (activo && res.ok) {
                    const data = await res.json();
                    const lista = Array.isArray(data) ? data : (data.content || []);
                    setMisLlamados(lista);
                    setTotalPaginas(data.totalPages ?? (lista.length > 0 ? 1 : 0));
                    setTotalElementos(data.totalElements ?? lista.length);
                }
            } catch (e) {
                console.error('Error al cargar mis llamados:', e);
            } finally {
                if (activo) setLoading(false);
            }
        };

        cargarMisLlamados();
        return () => {
            activo = false;
        };
    }, [api, loggedInUsername, pagina]);

    const formatearFecha = (ultimaFecha) => {
        if (!ultimaFecha) return 'No registrado';
        const fechaStr = ultimaFecha.split('T')[0];
        const partes = fechaStr.split('-');
        return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : ultimaFecha;
    };

    if (loading) return <Loading />;

    return (
        <div className="mt-4">
            <h3 className="mb-4">Mis Llamados Recientes</h3>
            {misLlamados.length === 0 ? (
                <p className="text-muted">No has realizado llamados aún.</p>
            ) : (
                <>
                    {/* Vista Desktop (Tabla) */}
                    <div className="table-responsive d-none d-md-block">
                        <table className="table table-hover">
                            <thead>
                                <tr>
                                    <th>Número</th>
                                    <th>Dirección</th>
                                    <th>Fecha</th>
                                    <th>Estado</th>
                                </tr>
                            </thead>
                            <tbody>
                                {misLlamados.map(llamado => (
                                    <tr key={llamado.id}>
                                        <td>{llamado.numero}</td>
                                        <td>{llamado.direccion}</td>
                                        <td>{formatearFecha(llamado.ultimaFecha)}</td>
                                        <td>
                                            {llamado.contesta ? (
                                                <span className="badge bg-success">Contesta</span>
                                            ) : (
                                                <span className="badge bg-warning text-body">No Contesta</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Vista Mobile (Tarjetas) */}
                    <div className="d-md-none">
                        {misLlamados.map(llamado => (
                            <div key={llamado.id} className="card shadow-sm mb-3 border-0 rounded-3">
                                <div className="card-body">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <h5 className="card-title text-primary fw-bold mb-0">{llamado.numero}</h5>
                                        {llamado.contesta ? (
                                            <span className="badge bg-success">Contesta</span>
                                        ) : (
                                            <span className="badge bg-warning text-body">No Contesta</span>
                                        )}
                                    </div>
                                    <p className="card-text mb-1 text-muted small">
                                        <strong>Dirección:</strong> {llamado.direccion}
                                    </p>
                                    <p className="card-text mb-0 text-muted small">
                                        <strong>Fecha:</strong> {formatearFecha(llamado.ultimaFecha)}
                                    </p>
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
                                Página {pagina + 1} de {totalPaginas} ({totalElementos} llamados)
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

export default MisLlamados;