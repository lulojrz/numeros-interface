import React from 'react'
import { createContext, useState, useEffect, useCallback, useRef } from 'react'
import Swal from 'sweetalert2'
import { fetchConCsrf } from '../utils/csrf'
import { traerTodosLosTerritorios } from '../utils/territorios'

export const NumerosContext = createContext()

export const NumerosProvider = ({ children }) => {

    const [numero, setNumero] = useState()
    const [numeros, setNumeros] = useState([])
    const [numerosCargados, setNumerosCargados] = useState(false)
    const [numerosFiltrados, setNumerosFiltrados] = useState(false)
    const [paginaNumeros, setPaginaNumeros] = useState(0)
    const paginaNumerosRef = useRef(0)
    const ultimaVerificacionRef = useRef(0)
    const aleatorioRequestIdRef = useRef(0)
    const [error, setError] = useState(false)
    const [loading, setLoading] = useState(false)
    const [isAuthenticated, setIsAuth] = useState(false)
    const [authReady, setAuthReady] = useState(false)
    const [authCheckError, setAuthCheckError] = useState(null)
    const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0)
    const [seleccionado, setSeleccionado] = useState(null)
    const [busqueda, setBusqueda] = useState("")
    const [filtroTerritorio, setFiltroTerritorio] = useState("")
    const [filtroEdificio, setFiltroEdificio] = useState("")
    const [filtroReservado, setFiltroReservado] = useState("")
    const [filtroFechaDesde, setFiltroFechaDesde] = useState("")
    const [filtroFechaHasta, setFiltroFechaHasta] = useState("")
    const [theme, setTheme] = useState(() => {
        return localStorage.getItem('theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    });

    // Estado del Buscador Inteligente Global
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const abrirBuscador = () => setIsSearchOpen(true);
    const cerrarBuscador = () => setIsSearchOpen(false);

    // Territorios en caché global
    const [territorios, setTerritorios] = useState([]);
    const [loadingTerritorios, setLoadingTerritorios] = useState(false);

    useEffect(() => {
        document.documentElement.setAttribute('data-bs-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    // Atajo global Ctrl+K / Cmd+K para abrir/cerrar buscador
    useEffect(() => {
        const handleGlobalKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsSearchOpen(prev => !prev);
            }
        };
        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, []);

    const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

    const limpiarSesionLocal = useCallback(() => {
        ['token', 'isAuth', 'usuario', 'usuarioId', 'privilegio', 'asignacion', 'habilitacionPublica', 'conductor']
            .forEach(key => localStorage.removeItem(key));
        ultimaVerificacionRef.current = 0;
        setIsAuth(false);
    }, []);

    const reintentarVerificacionSesion = useCallback(() => {
        setSessionCheckAttempt(attempt => attempt + 1);
    }, []);

    useEffect(() => {
        let active = true;

        const verificarSesion = async () => {
            const esCargaInicial = ultimaVerificacionRef.current === 0;
            if (esCargaInicial) {
                setAuthReady(false);
            }
            setAuthCheckError(null);

            const token = localStorage.getItem('token');
            if (localStorage.getItem('isAuth') !== 'true' || !token) {
                if (active) {
                    limpiarSesionLocal();
                    setAuthReady(true);
                }
                return;
            }

            try {
                const response = await fetch(`${api}/usuarios/me`, {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
                if (response.status === 401 || response.status === 403) {
                    if (active) {
                        limpiarSesionLocal();
                        setAuthReady(true);
                    }
                    return;
                }
                if (!response.ok) {
                    throw new Error(`No se pudo verificar la sesión (HTTP ${response.status}).`);
                }

                const usuarioActual = await response.json();
                if (!usuarioActual || !usuarioActual.usuario) {
                    throw new Error('El backend devolvió datos de sesión inválidos.');
                }

                if (active) {
                    ultimaVerificacionRef.current = Date.now();
                    localStorage.setItem('usuario', usuarioActual.usuario);
                    localStorage.setItem('usuarioId', usuarioActual.id ?? '');
                    localStorage.setItem('privilegio', usuarioActual.privilegio || '');
                    localStorage.setItem('asignacion', usuarioActual.asignacion || '');
                    if (usuarioActual.habilitacionPublica !== undefined) {
                        localStorage.setItem('habilitacionPublica', usuarioActual.habilitacionPublica);
                    }
                    localStorage.setItem(
                        'conductor',
                        String(usuarioActual.conductor === true || usuarioActual.conductor === 'true' || usuarioActual.conductor === 1 || usuarioActual.conductor === '1')
                    );
                    setIsAuth(true);
                    setAuthReady(true);
                }
            } catch (verificationError) {
                console.error('Error al verificar la sesión con el backend', verificationError);
                if (active) {
                    setAuthCheckError(verificationError);
                    setAuthReady(true);
                }
            }
        };

        verificarSesion();
        return () => {
            active = false;
        };
    }, [api, limpiarSesionLocal, sessionCheckAttempt]);

    useEffect(() => {
        const TIEMPO_MINIMO_REVALIDACION_MS = 10 * 60 * 1000;

        const verificarAlVolver = () => {
            if (document.visibilityState === 'visible' && localStorage.getItem('isAuth') === 'true') {
                const tiempoTranscurrido = Date.now() - ultimaVerificacionRef.current;
                if (tiempoTranscurrido > TIEMPO_MINIMO_REVALIDACION_MS) {
                    reintentarVerificacionSesion();
                }
            }
        };
        document.addEventListener('visibilitychange', verificarAlVolver);
        return () => {
            document.removeEventListener('visibilitychange', verificarAlVolver);
        };
    }, [reintentarVerificacionSesion]);

    const cargarTerritorios = async (force = false) => {
        if (!force && territorios.length > 0) return territorios;
        setLoadingTerritorios(true);
        try {
            const data = await traerTodosLosTerritorios(api);
            setTerritorios(data);
            return data;
        } catch (e) {
            console.error("Error al cargar territorios:", e);
            await Swal.fire({
                icon: 'error',
                title: 'No se pudieron cargar los territorios',
                text: e.message || 'Intenta nuevamente.'
            });
        } finally {
            setLoadingTerritorios(false);
        }
        return [];
    };

    const Toast = Swal.mixin({
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
        didOpen: (toast) => {
            toast.onmouseenter = Swal.stopTimer;
            toast.onmouseleave = Swal.resumeTimer;
        }
    });

    const actualizarNumero = async (objetoActualizado) => {
        setNumeros(prev => prev.map(n => n.id === objetoActualizado.id ? objetoActualizado : n));

        try {
            const res = await fetchConCsrf(`${api}/api/editar/${objetoActualizado.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(objetoActualizado)
            });
            if (!res.ok) throw new Error('Error al editar');

            Toast.fire({
                icon: 'success',
                title: 'Número actualizado con éxito'
            });
        } catch (error) {
            Toast.fire({
                icon: 'error',
                title: 'Error al actualizar el número'
            });
            cargarProductos(paginaNumerosRef.current);
        }
    };

    const cargarProductos = useCallback(async (page = 0, usarFiltros = true) => {
        setLoading(true);
        setError(false);
        try {
            const params = new URLSearchParams({
                page: String(page),
                size: '50'
            });

            if (usarFiltros) {
                if (busqueda.trim()) params.append('direccion', busqueda.trim());
                if (filtroTerritorio.trim()) params.append('territorio', filtroTerritorio.trim());
                if (filtroEdificio.trim()) params.append('edificio', filtroEdificio.trim());
                if (filtroReservado === 'si') params.append('reservado', 'true');
                if (filtroReservado === 'no') params.append('reservado', 'false');
                if (filtroFechaDesde) params.append('fechaDesde', filtroFechaDesde);
                if (filtroFechaHasta) params.append('fechaHasta', filtroFechaHasta);
            }
            const hayFiltros =
                usarFiltros &&
                (busqueda.trim() ||
                    filtroTerritorio.trim() ||
                    filtroEdificio.trim() ||
                    filtroReservado ||
                    filtroFechaDesde ||
                    filtroFechaHasta);

            const response = await fetchConCsrf(`${api}/api/numeros?${params.toString()}`);
            if (!response.ok) {
                throw new Error(`No se pudieron cargar los números (HTTP ${response.status}).`);
            }

            const data = await response.json();
            const lista = Array.isArray(data) ? data : (Array.isArray(data?.content) ? data.content : null);
            if (!lista) {
                throw new Error('El backend no devolvió una lista de números válida.');
            }
            setNumeros(lista);
            setNumerosCargados(true);
            setNumerosFiltrados(Boolean(hayFiltros));
            setPaginaNumeros(page);
            paginaNumerosRef.current = page;
            return lista;
        } catch (error) {
            console.error('Error al cargar los números telefónicos:', error);
            setError(true);
            setNumeros([]);
            setNumerosCargados(false);
            setNumerosFiltrados(false);
        } finally {
            setLoading(false);
        }
        return [];
    }, [api, busqueda, filtroTerritorio, filtroEdificio, filtroReservado, filtroFechaDesde, filtroFechaHasta]);

    const obtenerNumeroAleatorio = useCallback(async () => {
        const requestId = ++aleatorioRequestIdRef.current;
        setLoading(true);
        setError(false);
        try {
            const response = await fetchConCsrf(`${api}/api/numeros/aleatorio`);
            if (requestId !== aleatorioRequestIdRef.current) return null;

            if (response.status === 204) {
                setNumeros([]);
                setNumerosCargados(true);
                setNumerosFiltrados(false);
                return null;
            }
            if (!response.ok) {
                throw new Error(`No se pudo obtener un número aleatorio (HTTP ${response.status}).`);
            }

            const data = await response.json();
            if (requestId !== aleatorioRequestIdRef.current) return null;

            setNumeros(data ? [data] : []);
            setNumerosCargados(true);
            setNumerosFiltrados(false);
            return data;
        } catch (err) {
            if (requestId === aleatorioRequestIdRef.current) {
                console.error('Error al obtener número aleatorio:', err);
                setError(true);
                setNumeros([]);
                setNumerosCargados(false);
            }
            return null;
        } finally {
            if (requestId === aleatorioRequestIdRef.current) {
                setLoading(false);
            }
        }
    }, [api]);

    useEffect(() => {
        if (!isAuthenticated) {
            aleatorioRequestIdRef.current += 1;
            setNumeros([]);
            setNumerosCargados(false);
            setNumerosFiltrados(false);
            setError(false);
            setPaginaNumeros(0);
            paginaNumerosRef.current = 0;
            setLoading(false);
            return;
        }
    }, [isAuthenticated]);

    const productosFiltrados = [...numeros].sort((a, b) => {
        const terrA = String(a.territorio || '');
        const terrB = String(b.territorio || '');
        const diffTerr = terrA.localeCompare(terrB, undefined, { numeric: true, sensitivity: 'base' });
        if (diffTerr !== 0) return diffTerr;

        const edificioA = String(a.edificio || '');
        const edificioB = String(b.edificio || '');
        return edificioA.localeCompare(edificioB, undefined, { numeric: true, sensitivity: 'base' });
    });

    const eliminarNumero = async (id) => {
        const result = await Swal.fire({
            title: '¿Estás seguro?',
            text: "Deseas eliminar este número? Esta acción no se puede revertir.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#0d6efd',
            cancelButtonColor: '#dc3545',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;

        try {
            await fetchConCsrf(`${api}/api/borrar/${id}`, {
                method: 'DELETE'
            });
            Toast.fire({
                icon: 'success',
                title: 'Número eliminado con éxito'
            });
            cargarProductos(paginaNumerosRef.current);
        } catch (error) {
            Toast.fire({
                icon: 'error',
                title: 'Error al eliminar el número'
            });
        }
    };

    const agregarNumero = async (number) => {
        try {
            await fetchConCsrf(`${api}/api/agregar`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(number)
            });
            Toast.fire({
                icon: 'success',
                title: 'Número agregado con éxito'
            });
            cargarProductos(paginaNumerosRef.current);
        } catch (error) {
            Toast.fire({
                icon: 'error',
                title: 'Error al agregar el número'
            });
        }
    };

    const actualizarReserva = async (filtrados, usuarioSeleccionado) => {
        if (!filtrados || filtrados.length === 0) return;

        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const currentDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

        const ids = filtrados.map(num => num.id);
        const idsSet = new Set(ids);

        setNumeros(prev => prev.map(n => idsSet.has(n.id) ? {
            ...n,
            reservado: true,
            fechaReserva: currentDate,
            reservadoA: usuarioSeleccionado ? { usuario: usuarioSeleccionado.usuario } : null
        } : n));

        try {
            const res = await fetchConCsrf(`${api}/api/numeros/reservar-lote`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ids,
                    usuario: usuarioSeleccionado ? usuarioSeleccionado.usuario : null
                })
            });
            if (!res.ok) throw new Error('Error al reservar lote');

            Toast.fire({ icon: 'success', title: 'Números reservados con éxito' });
        } catch (error) {
            Toast.fire({ icon: 'error', title: 'Error en el servidor al guardar reservas' });
            cargarProductos(paginaNumerosRef.current);
        }
    };

    const sacarReservados = async (filtrados) => {
        if (!filtrados || filtrados.length === 0) return;

        const ids = filtrados.map(num => num.id);
        const idsSet = new Set(ids);

        setNumeros(prev => prev.map(n => idsSet.has(n.id) ? {
            ...n,
            reservado: false,
            reservadoA: null,
            fechaReserva: null
        } : n));

        try {
            const res = await fetchConCsrf(`${api}/api/numeros/liberar-lote`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids })
            });
            if (!res.ok) throw new Error('Error al liberar lote');

            Toast.fire({ icon: 'success', title: 'Reservados sacados con éxito' });
        } catch (error) {
            Toast.fire({ icon: 'error', title: 'Error en el servidor al liberar reservas' });
            cargarProductos(paginaNumerosRef.current);
        }
    };

    const reiniciarContesta = async (filtrados) => {
        if (!filtrados || filtrados.length === 0) return;

        const ids = filtrados.map(num => num.id);
        const idsSet = new Set(ids);

        setNumeros(prev => prev.map(n => idsSet.has(n.id) ? {
            ...n,
            contesta: false
        } : n));

        try {
            const res = await fetchConCsrf(`${api}/api/numeros/reiniciar-contesta-lote`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids })
            });
            if (!res.ok) throw new Error('Error al reiniciar contesta');

            Toast.fire({ icon: 'success', title: 'Números marcados como "No contesta"' });
        } catch (error) {
            Toast.fire({ icon: 'error', title: 'Error al reiniciar contesta' });
            cargarProductos(paginaNumerosRef.current);
        }
    };

    return (
        <NumerosContext.Provider value={{
            numero, setNumero, actualizarNumero, numeros, setNumeros, numerosCargados, numerosFiltrados, error, loading,
            paginaNumeros, obtenerNumeroAleatorio,
            isAuthenticated, setIsAuth, authReady, authCheckError, reintentarVerificacionSesion,
            limpiarSesionLocal, eliminarNumero, seleccionado, setSeleccionado,
            agregarNumero, cargarProductos, productosFiltrados, busqueda, setBusqueda,
            filtroTerritorio, setFiltroTerritorio, filtroEdificio, setFiltroEdificio,
            filtroReservado, setFiltroReservado, filtroFechaDesde, setFiltroFechaDesde,
            filtroFechaHasta, setFiltroFechaHasta, actualizarReserva, sacarReservados,
            reiniciarContesta, theme, setTheme,
            isSearchOpen, setIsSearchOpen, abrirBuscador, cerrarBuscador,
            territorios, setTerritorios, loadingTerritorios, cargarTerritorios
        }}>
            {children}
        </NumerosContext.Provider>
    )
}