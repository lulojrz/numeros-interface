import React, { useEffect, useState, useContext } from 'react';
import { NumerosContext } from '../context/NumerosContext';
import PantallaNumero from './PantallaNumero';

const Numeros = ({ numeroSeleccionadoId, onLimpiarSeleccionado, onPedirOtro }) => {
    const { numeros, setNumero, numero, cambiarEstadoNumero } = useContext(NumerosContext);
    const [objetoActivo, setObjetoActivo] = useState(null);
    const loggedInUsername = localStorage.getItem('usuario');
    const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

    const filtrador = numeros
        .filter((num) => {
            const isReservedForOther = num.reservado && num.reservadoA?.usuario !== loggedInUsername;
            return num.contesta === false && num.tocar !== false && !isReservedForOther;
        })
        .sort((a, b) => new Date(a.ultimaFecha || 0) - new Date(b.ultimaFecha || 0));

    useEffect(() => {
        let activo = true;

        // 1. Si viene un número específico seleccionado desde el buscador
        if (numeroSeleccionadoId) {
            const encontradoEnMemoria = numeros.find((n) => n.id === numeroSeleccionadoId);
            if (encontradoEnMemoria) {
                setObjetoActivo(encontradoEnMemoria);
                setNumero(encontradoEnMemoria.numero);
                return;
            }

            // Si no está en memoria porque solo cargamos 1 aleatorio, lo pedimos puntual por ID
            const cargarPorId = async () => {
                try {
                    const token = localStorage.getItem('token');
                    const res = await fetch(`${api}/api/numeros/${numeroSeleccionadoId}`, {
                        headers: token ? { Authorization: `Bearer ${token}` } : {}
                    });
                    if (activo && res.ok) {
                        const data = await res.json();
                        setObjetoActivo(data);
                        setNumero(data.numero);
                    }
                } catch (e) {
                    console.error('Error al cargar número seleccionado:', e);
                }
            };

            cargarPorId();
            return () => {
                activo = false;
            };
        }

        // 2. Si no hay número específico, mostramos el número aleatorio traído del backend
        if (filtrador.length > 0) {
            setObjetoActivo(filtrador[0]);
            setNumero(filtrador[0]?.numero);
        } else if (numeros.length > 0) {
            setObjetoActivo(null);
        }
    }, [api, numeros, numeroSeleccionadoId, setNumero]);

    const handleSiguienteAleatorio = async () => {
        if (onLimpiarSeleccionado) onLimpiarSeleccionado();
        if (onPedirOtro) {
            await onPedirOtro();
        }
    };

    // Envuelve cambiarEstadoNumero para que tras registrar la llamada pida otro número nuevo al azar
    const handleCambiarEstado = async (...args) => {
        const res = await cambiarEstadoNumero(...args);
        if (!numeroSeleccionadoId && onPedirOtro) {
            await onPedirOtro();
        }
        return res;
    };

    return (
        <>
            {numeroSeleccionadoId && objetoActivo && (
                <div className="d-flex justify-content-center mb-3">
                    <div className="badge bg-primary bg-opacity-10 text-primary border border-primary px-3 py-2 rounded-pill d-inline-flex align-items-center gap-2 shadow-sm">
                        <i className="bi bi-geo-alt-fill"></i>
                        <span>Dirección seleccionada del buscador</span>
                        <button
                            type="button"
                            className="btn btn-sm btn-link text-primary p-0 ms-2 text-decoration-none fw-bold"
                            onClick={handleSiguienteAleatorio}
                            title="Ir a números aleatorios pendientes"
                        >
                            <i className="bi bi-shuffle me-1"></i> Ir a aleatorios
                        </button>
                    </div>
                </div>
            )}

            <PantallaNumero
                numero={numero}
                cambiarEstadoNumero={handleCambiarEstado}
                objeto={objetoActivo || (filtrador.length > 0 ? filtrador[0] : null)}
                onSiguienteNumero={handleSiguienteAleatorio}
            />
        </>
    );
};

export default Numeros;