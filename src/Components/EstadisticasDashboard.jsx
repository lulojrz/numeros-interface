import React, { useState, useEffect, useContext, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { NumerosContext } from '../context/NumerosContext';
import {
    PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
    BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';

// Función para calcular el año de servicio vigente (Septiembre - Agosto)
const getServiceYear = (date = new Date()) => {
    const month = date.getMonth(); // 0 a 11 (8 = Septiembre)
    const year = date.getFullYear();
    return month >= 8 ? year + 1 : year;
};

// Evita desfase horario UTC-3 al parsear fechas YYYY-MM-DD o ISO
const parsearFechaLocal = (fStr) => {
    if (!fStr) return null;
    const soloFecha = String(fStr).split('T')[0];
    const d = new Date(`${soloFecha}T12:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
};

const EstadisticasDashboard = () => {
    const navigate = useNavigate();
    const { cargarTerritorios } = useContext(NumerosContext);

    const [turnos, setTurnos] = useState([]);
    const [territorios, setTerritorios] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorCarga, setErrorCarga] = useState('');
    const [intentoCarga, setIntentoCarga] = useState(0);
    const api = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

    const currentServiceYear = getServiceYear();

    // --- Telefónica Stats ---
    const [statsTelefonica, setStatsTelefonica] = useState({
        total: 0,
        contestados: 0,
        pendientes: 0,
        reservados: 0
    });

    const totalNumeros = statsTelefonica.total;
    const cantidadContestados = statsTelefonica.contestados;
    const cantidadPendientes = statsTelefonica.pendientes;

    const progresoTelefonica = totalNumeros > 0
        ? Math.round((cantidadContestados / totalNumeros) * 100)
        : 0;

    const necesitaReinicio = progresoTelefonica >= 80;

    const dataPieTelefonica = [
        { name: 'Contestados', value: cantidadContestados },
        { name: 'Sin Contestar', value: cantidadPendientes }
    ];
    const COLORS_TELEFONICA = ['#10b981', '#cbd5e1'];

    // Cargar todos los datos del dashboard en paralelo (reutilizando caché de territorios si existe)
    useEffect(() => {
        let activo = true;

        const fetchData = async () => {
            setLoading(true);
            setErrorCarga('');
            try {
                const [resTurnos, dataTerritorios, resStatsTel] = await Promise.all([
                    fetch(`${api}/api/turnos/todos?year=${currentServiceYear}`),
                    cargarTerritorios(),
                    fetch(`${api}/api/numeros/estadisticas`)
                ]);

                if (!activo) return;
                if (!resTurnos.ok) {
                    throw new Error(resTurnos.status === 403
                        ? 'No tienes permiso para consultar las estadísticas de turnos.'
                        : `No se pudieron cargar los turnos (HTTP ${resTurnos.status}).`);
                }
                if (!resStatsTel.ok) {
                    throw new Error(resStatsTel.status === 403
                        ? 'No tienes permiso para consultar las estadísticas telefónicas.'
                        : `No se pudieron cargar las estadísticas telefónicas (HTTP ${resStatsTel.status}).`);
                }

                const [listaTurnos, statsTelefonicaData] = await Promise.all([
                    resTurnos.json(),
                    resStatsTel.json()
                ]);
                if (!Array.isArray(listaTurnos) || !Array.isArray(dataTerritorios)) {
                    throw new Error('El backend devolvió datos de estadísticas con un formato inválido.');
                }
                if (!statsTelefonicaData || typeof statsTelefonicaData !== 'object' || Array.isArray(statsTelefonicaData)) {
                    throw new Error('El backend devolvió estadísticas telefónicas con un formato inválido.');
                }
                setTurnos(listaTurnos);
                setTerritorios(dataTerritorios);
                setStatsTelefonica(statsTelefonicaData);
            } catch (error) {
                console.error("Error al cargar datos", error);
                if (activo) setErrorCarga(error.message || 'No se pudieron cargar las estadísticas.');
            } finally {
                if (activo) setLoading(false);
            }
        };

        fetchData();
        return () => {
            activo = false;
        };
    }, [api, currentServiceYear, cargarTerritorios, intentoCarga]);

    // --- Pública Stats (12 meses del Año de Servicio vigente: Septiembre a Agosto) ---
    const { dataMensual, totalCuposCubiertos } = useMemo(() => {
        const mesesSY = [
            { mes: 8, label: 'Sep' },
            { mes: 9, label: 'Oct' },
            { mes: 10, label: 'Nov' },
            { mes: 11, label: 'Dic' },
            { mes: 0, label: 'Ene' },
            { mes: 1, label: 'Feb' },
            { mes: 2, label: 'Mar' },
            { mes: 3, label: 'Abr' },
            { mes: 4, label: 'May' },
            { mes: 5, label: 'Jun' },
            { mes: 6, label: 'Jul' },
            { mes: 7, label: 'Ago' }
        ];

        const conteoPorMes = new Map(mesesSY.map(m => [m.mes, 0]));
        let totalCupos = 0;

        turnos.forEach(turno => {
            if (!turno.fecha) return;
            const [, month] = turno.fecha.split('-').map(Number);
            const tMonth = month - 1;
            const cuposOcupados = (turno.publicador1 ? 1 : 0) + (turno.publicador2 ? 1 : 0);

            if (conteoPorMes.has(tMonth)) {
                conteoPorMes.set(tMonth, conteoPorMes.get(tMonth) + cuposOcupados);
                totalCupos += cuposOcupados;
            }
        });

        const mensual = mesesSY.map(m => ({
            name: m.label,
            'Cupos Cubiertos': conteoPorMes.get(m.mes) || 0
        }));

        return { dataMensual: mensual, totalCuposCubiertos: totalCupos };
    }, [turnos]);

    // --- Territorios Stats y Alarmas ---
    const terrStats = useMemo(() => {
        const total = territorios.length;
        const asignados = territorios.filter(t => t.asignadoA).length;
        const sinAsignar = total - asignados;

        const dataAsignacion = [
            { name: 'Asignados', value: asignados },
            { name: 'Sin Asignar', value: sinAsignar }
        ];

        let nunca = 0;
        let recientes = 0; // <= 30 dias
        let medios = 0;    // 31 a 90 dias
        let antiguos = 0;  // > 90 dias

        const hoy = new Date();

        // Rango de fechas del año de servicio vigente (1 Sept del año anterior al 31 Ago del año actual)
        const inicioSY = new Date(currentServiceYear - 1, 8, 1, 0, 0, 0);
        const finSY = new Date(currentServiceYear, 7, 31, 23, 59, 59);

        let cubiertosEnSY = 0;
        const alarmasList = [];

        territorios.forEach(t => {
            let trabajadoEnEsteSY = false;
            if (t.ultimaFechaTrabajada) {
                const f = parsearFechaLocal(t.ultimaFechaTrabajada);
                if (f && f >= inicioSY && f <= finSY) trabajadoEnEsteSY = true;
            }
            if (!trabajadoEnEsteSY && Array.isArray(t.fechasTrabajado)) {
                trabajadoEnEsteSY = t.fechasTrabajado.some(fStr => {
                    const f = parsearFechaLocal(fStr);
                    return f && f >= inicioSY && f <= finSY;
                });
            }
            if (trabajadoEnEsteSY) cubiertosEnSY++;

            if (!t.ultimaFechaTrabajada) {
                nunca++;
                alarmasList.push({
                    ...t,
                    diffDays: 9999,
                    nivelAlarma: 'critica',
                    motivo: 'Nunca trabajado',
                    meses: 'Sin visitas'
                });
            } else {
                const fecha = parsearFechaLocal(t.ultimaFechaTrabajada) || new Date(t.ultimaFechaTrabajada);
                const diffTime = Math.max(0, hoy - fecha);
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                if (diffDays <= 30) recientes++;
                else if (diffDays <= 90) medios++;
                else antiguos++;

                if (diffDays >= 180) {
                    alarmasList.push({
                        ...t,
                        diffDays,
                        nivelAlarma: 'critica',
                        motivo: `Hace ${Math.floor(diffDays / 30)} meses`,
                        meses: `${Math.floor(diffDays / 30)} meses`
                    });
                } else if (diffDays >= 120) {
                    alarmasList.push({
                        ...t,
                        diffDays,
                        nivelAlarma: 'atencion',
                        motivo: `Hace ${Math.floor(diffDays / 30)} meses`,
                        meses: `${Math.floor(diffDays / 30)} meses`
                    });
                }
            }
        });

        alarmasList.sort((a, b) => b.diffDays - a.diffDays);

        const dataAntiguedad = [
            { name: 'Nunca Trabajados', value: nunca, fill: '#ef4444' },
            { name: 'Más de 3 meses', value: antiguos, fill: '#f97316' },
            { name: '1 a 3 meses', value: medios, fill: '#eab308' },
            { name: 'Menos de 1 mes', value: recientes, fill: '#22c55e' },
        ];

        const porcentajeAsignados = total > 0 ? Math.round((asignados / total) * 100) : 0;
        const porcentajeCoberturaSY = total > 0 ? Math.round((cubiertosEnSY / total) * 100) : 0;

        return {
            dataAsignacion,
            dataAntiguedad,
            total,
            asignados,
            porcentajeAsignados,
            nunca,
            sinAsignar,
            cubiertosEnSY,
            porcentajeCoberturaSY,
            alarmasList
        };
    }, [territorios, currentServiceYear]);

    // --- Métricas de Edificios y Departamentos ---
    const edificiosStats = useMemo(() => {
        let totalEdificios = 0;
        let totalDeptos = 0;
        let atendieron = 0;
        let noEnCasa = 0;
        let ocupados = 0;
        let revisitas = 0;
        let noTocar = 0;
        let noVisitados = 0;

        const ranking = [];

        territorios.forEach(t => {
            (t.manzanas || []).forEach(m => {
                (m.edificios || []).forEach(e => {
                    totalEdificios++;
                    const deptos = e.departamentos || [];
                    const cantDeptos = deptos.length;
                    totalDeptos += cantDeptos;
                    let atendidosEnEd = 0;

                    deptos.forEach(d => {
                        if (!d.tocar) {
                            noTocar++;
                        } else if (d.estado === 'Atendió') {
                            atendieron++;
                            atendidosEnEd++;
                        } else if (d.estado === 'No en casa') {
                            noEnCasa++;
                        } else if (d.estado === 'Ocupado') {
                            ocupados++;
                        } else if (d.estado === 'Revisita') {
                            revisitas++;
                            atendidosEnEd++;
                        } else {
                            noVisitados++;
                        }
                    });

                    if (cantDeptos > 0) {
                        ranking.push({
                            id: e.id,
                            direccion: e.direccion,
                            territorioNumero: t.numero,
                            manzanaNombre: m.nombre,
                            total: cantDeptos,
                            atendieron: atendidosEnEd,
                            porcentaje: Math.round((atendidosEnEd / cantDeptos) * 100),
                            territorioId: t.id,
                            manzanaId: m.id
                        });
                    }
                });
            });
        });

        ranking.sort((a, b) => b.porcentaje - a.porcentaje || b.total - a.total);

        const dataTimbresPie = [
            { name: 'Atendió / Revisita', value: atendieron + revisitas, color: '#10b981' },
            { name: 'No en casa', value: noEnCasa, color: '#f59e0b' },
            { name: 'Ocupado', value: ocupados, color: '#64748b' },
            { name: 'No Tocar', value: noTocar, color: '#ef4444' },
            { name: 'No Visitado', value: noVisitados, color: '#cbd5e1' }
        ].filter(d => d.value > 0);

        const totalTocados = atendieron + noEnCasa + ocupados + revisitas;
        const tasaEfectividad = totalTocados > 0 ? Math.round(((atendieron + revisitas) / totalTocados) * 100) : 0;

        return {
            totalEdificios,
            totalDeptos,
            atendieron,
            noEnCasa,
            ocupados,
            revisitas,
            totalTocados,
            noTocar,
            noVisitados,
            tasaEfectividad,
            dataTimbresPie,
            topEdificios: ranking.slice(0, 5)
        };
    }, [territorios]);

    if (loading) {
        return (
            <div className="text-center py-5">
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Cargando métricas...</span>
                </div>
            </div>
        );
    }
    if (errorCarga) {
        return (
            <div className="alert alert-danger my-4" role="alert">
                <p className="mb-2">{errorCarga}</p>
                <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setIntentoCarga(attempt => attempt + 1)}>
                    Reintentar
                </button>
            </div>
        );
    }

    return (
        <div className="container-fluid p-0 mt-3 pb-5" style={{ minWidth: 0, overflowX: 'hidden' }}>

            {/* Header */}
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4 bg-body p-3 rounded-4 shadow-sm border">
                <div>
                    <h4 className="fw-bold text-body m-0 d-flex align-items-center gap-2">
                        <i className="bi bi-bar-chart-fill text-primary"></i>
                        Tablero de Estadísticas
                    </h4>
                    <span className="text-body-secondary small">
                        Año de servicio {currentServiceYear} (Septiembre {currentServiceYear - 1} – Agosto {currentServiceYear})
                    </span>
                </div>
            </div>

            {/* SECCIÓN 1: ALARMAS DE TERRITORIOS INACTIVOS / FRÍOS */}
            {terrStats.alarmasList.length > 0 && (
                <div className="card border-0 shadow-sm rounded-4 mb-4 overflow-hidden border-start border-danger border-5 bg-body">
                    <div className="card-header bg-danger bg-opacity-10 border-0 p-3 d-flex justify-content-between align-items-center">
                        <div className="d-flex align-items-center gap-2">
                            <span className="badge bg-danger rounded-circle p-2 d-flex align-items-center justify-content-center">
                                <i className="bi bi-bell-fill fs-6"></i>
                            </span>
                            <div>
                                <h6 className="fw-bold text-danger mb-0">
                                    ¡Alarma de Inactividad! {terrStats.alarmasList.length} Territorios Requieren Salida Urgente
                                </h6>
                                <small className="text-body-secondary">
                                    Territorios con más de 4 meses sin trabajarse o que nunca fueron visitados.
                                </small>
                            </div>
                        </div>
                        <span className="badge bg-danger rounded-pill px-3 py-2 fw-bold">
                            {terrStats.alarmasList.length} en Alerta
                        </span>
                    </div>
                    <div className="card-body p-3">
                        <div className="row g-2">
                            {terrStats.alarmasList.slice(0, 6).map(t => (
                                <div className="col-12 col-md-6 col-lg-4" key={t.id}>
                                    <div
                                        className="p-3 rounded-3 border bg-body-tertiary d-flex justify-content-between align-items-center hover-shadow"
                                        style={{ transition: 'all 0.2s ease', cursor: 'pointer' }}
                                        onClick={() => navigate('/edificios', { state: { territorioId: t.id, t: Date.now() } })}
                                        title="Click para abrir este territorio"
                                    >
                                        <div>
                                            <div className="d-flex align-items-center gap-2">
                                                <span className="fw-bold text-body fs-6">Territorio #{t.numero}</span>
                                                <span className={`badge ${t.nivelAlarma === 'critica' ? 'bg-danger' : 'bg-warning text-dark'} rounded-pill`} style={{ fontSize: '0.65rem' }}>
                                                    {t.motivo}
                                                </span>
                                            </div>
                                            <small className="text-body-secondary d-block mt-1">
                                                {t.asignadoA ? `Asignado a: ${t.asignadoA.nombre}` : '⚠️ Sin asignar actualmente'}
                                            </small>
                                        </div>
                                        <button className="btn btn-sm btn-outline-danger rounded-pill px-2 py-1">
                                            <i className="bi bi-arrow-right"></i>
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* SECCIÓN 2: TARJETAS DE COBERTURA GENERAL */}
            <div className="row g-3 mb-4">
                {/* Cobertura del Año de Servicio */}
                <div className="col-12 col-md-4">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-body p-3">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-body-secondary small fw-bold text-uppercase">Cobertura Año {currentServiceYear}</span>
                            <span className="badge bg-primary bg-opacity-10 text-primary rounded-pill p-2">
                                <i className="bi bi-calendar-range fs-5"></i>
                            </span>
                        </div>
                        <h2 className="fw-bold text-primary mb-1">{terrStats.porcentajeCoberturaSY}%</h2>
                        <span className="text-body-secondary small mb-3">
                            {terrStats.cubiertosEnSY} de {terrStats.total} territorios trabajados en este ciclo
                        </span>
                        <div className="progress mt-auto" style={{ height: '8px' }}>
                            <div
                                className="progress-bar bg-primary"
                                role="progressbar"
                                style={{ width: `${terrStats.porcentajeCoberturaSY}%` }}
                            ></div>
                        </div>
                    </div>
                </div>

                {/* Asignación de Territorios */}
                <div className="col-12 col-md-4">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-body p-3">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-body-secondary small fw-bold text-uppercase">Territorios Asignados</span>
                            <span className="badge bg-info bg-opacity-10 text-info rounded-pill p-2">
                                <i className="bi bi-person-check fs-5"></i>
                            </span>
                        </div>
                        <h2 className="fw-bold text-info mb-1">{terrStats.porcentajeAsignados}%</h2>
                        <span className="text-body-secondary small mb-3">
                            {terrStats.asignados} asignados • {terrStats.sinAsignar} libres para asignar
                        </span>
                        <div className="progress mt-auto" style={{ height: '8px' }}>
                            <div
                                className="progress-bar bg-info"
                                role="progressbar"
                                style={{ width: `${terrStats.porcentajeAsignados}%` }}
                            ></div>
                        </div>
                    </div>
                </div>

                {/* Efectividad en Edificios */}
                <div className="col-12 col-md-4">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-body p-3">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-body-secondary small fw-bold text-uppercase">Efectividad en Edificios</span>
                            <span className="badge bg-success bg-opacity-10 text-success rounded-pill p-2">
                                <i className="bi bi-building-check fs-5"></i>
                            </span>
                        </div>
                        <h2
                            className="fw-bold text-success mb-1"
                            title="(Atendió + Revisita) / (Atendió + Revisita + No en casa + Ocupado)"
                        >
                            {edificiosStats.tasaEfectividad}%
                        </h2>
                        <span className="text-body-secondary small mb-3">
                            {edificiosStats.atendieron + edificiosStats.revisitas} respuestas de {edificiosStats.totalTocados} timbres visitados
                        </span>
                        <div className="progress mt-auto" style={{ height: '8px' }}>
                            <div
                                className="progress-bar bg-success"
                                role="progressbar"
                                style={{ width: `${edificiosStats.tasaEfectividad}%` }}
                            ></div>
                        </div>
                    </div>
                </div>
            </div>

            {/* SECCIÓN 3: GRÁFICOS Y DETALLES */}
            <div className="row g-3 g-lg-4">

                {/* 1. Edificios: Estados de Timbres */}
                <div className="col-12 col-xl-6">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-body p-3 p-md-4" style={{ minWidth: 0 }}>
                        <h5 className="fw-bold text-primary mb-1">
                            <i className="bi bi-buildings me-2"></i>
                            Porteros y Timbres de Edificios
                        </h5>
                        <p className="text-body-secondary small mb-3">
                            Distribución de estados en los {edificiosStats.totalEdificios} edificios ({edificiosStats.totalDeptos} departamentos).
                        </p>

                        <div style={{ height: '260px', width: '100%', minWidth: 0, overflow: 'hidden' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={edificiosStats.dataTimbresPie}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={55}
                                        outerRadius={90}
                                        paddingAngle={4}
                                        dataKey="value"
                                    >
                                        {edificiosStats.dataTimbresPie.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.color} />
                                        ))}
                                    </Pie>
                                    <RechartsTooltip />
                                    <Legend verticalAlign="bottom" height={36} wrapperStyle={{ maxWidth: '100%', fontSize: '0.75rem' }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>

                        {/* Top 3 edificios con mayor atención */}
                        {edificiosStats.topEdificios.length > 0 && (
                            <div className="mt-3 pt-3 border-top">
                                <small className="fw-bold text-body-secondary text-uppercase d-block mb-2">
                                    🏢 Edificios con mejor tasa de respuesta:
                                </small>
                                <div className="d-flex flex-column gap-2">
                                    {edificiosStats.topEdificios.slice(0, 3).map(ed => (
                                        <div
                                            key={ed.id}
                                            className="d-flex flex-column flex-sm-row justify-content-sm-between align-items-start gap-2 p-2 rounded bg-body-tertiary small"
                                            style={{ cursor: 'pointer' }}
                                            onClick={() => navigate('/edificios', { state: { territorioId: ed.territorioId, manzanaId: ed.manzanaId, edificioId: ed.id, t: Date.now() } })}
                                        >
                                            <span className="fw-semibold text-body text-break me-sm-2" style={{ minWidth: 0 }}>
                                                {ed.direccion} <span className="text-body-secondary fw-normal">(T#{ed.territorioNumero})</span>
                                            </span>
                                            <span className="badge bg-success bg-opacity-10 text-success border border-success rounded-pill px-2">
                                                {ed.porcentaje}% atendió ({ed.atendieron}/{ed.total})
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* 2. Territorios: Antigüedad de Trabajo */}
                <div className="col-12 col-xl-6">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-body p-3 p-md-4" style={{ minWidth: 0 }}>
                        <h5 className="fw-bold text-warning mb-1">
                            <i className="bi bi-clock-history me-2"></i>
                            Antigüedad de Territorios
                        </h5>
                        <p className="text-body-secondary small mb-3">
                            Tiempo transcurrido desde la última vez que fueron trabajados.
                        </p>

                        <div style={{ height: '320px', width: '100%', minWidth: 0, overflow: 'hidden' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={terrStats.dataAntiguedad} layout="vertical" margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                                    <XAxis type="number" axisLine={false} tickLine={false} />
                                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={95} />
                                    <RechartsTooltip cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
                                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={28}>
                                        {terrStats.dataAntiguedad.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                {/* 3. Telefónica: Progreso */}
                <div className="col-12 col-md-6">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-body p-3 p-md-4" style={{ minWidth: 0 }}>
                        <h5 className="fw-bold text-success mb-1">
                            <i className="bi bi-telephone-fill me-2"></i>
                            Progreso Telefónico
                        </h5>
                        <p className="text-body-secondary small mb-3">
                            Porcentaje de números con respuesta en la base telefónica.
                        </p>

                        <div style={{ height: '240px', width: '100%', minWidth: 0, overflow: 'hidden' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={dataPieTelefonica}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={55}
                                        outerRadius={85}
                                        paddingAngle={5}
                                        dataKey="value"
                                    >
                                        {dataPieTelefonica.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS_TELEFONICA[index % COLORS_TELEFONICA.length]} />
                                        ))}
                                    </Pie>
                                    <RechartsTooltip />
                                    <Legend verticalAlign="bottom" height={36} wrapperStyle={{ maxWidth: '100%', fontSize: '0.75rem' }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>

                        <div className="text-center mt-2">
                            <h3 className={`fw-bold mb-0 ${necesitaReinicio ? 'text-warning' : 'text-success'}`}>
                                {progresoTelefonica}%
                            </h3>
                            <span className="text-body-secondary small">
                                Contactados ({cantidadContestados} de {totalNumeros})
                            </span>
                        </div>
                    </div>
                </div>

                {/* 4. Pública: Evolución Mensual del Año de Servicio */}
                <div className="col-12 col-md-6">
                    <div className="card border-0 shadow-sm rounded-4 h-100 bg-body p-3 p-md-4" style={{ minWidth: 0 }}>
                        <h5 className="fw-bold text-info mb-1">
                            <i className="bi bi-calendar3 me-2"></i>
                            Turnos de Predicación Pública
                        </h5>
                        <p className="text-body-secondary small mb-3">
                            Cupos cubiertos por mes (Septiembre {currentServiceYear - 1} – Agosto {currentServiceYear}).
                        </p>

                        <div style={{ height: '240px', width: '100%', minWidth: 0, overflow: 'hidden' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={dataMensual} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} interval={0} fontSize={12} />
                                    <YAxis axisLine={false} tickLine={false} width={30} allowDecimals={false} />
                                    <RechartsTooltip cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
                                    <Bar dataKey="Cupos Cubiertos" fill="#0ea5e9" radius={[4, 4, 0, 0]} barSize={20} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>

                        <div className="text-center mt-2">
                            <span className="text-body-secondary small">
                                {turnos.length} turnos ({totalCuposCubiertos} cupos cubiertos) en el ciclo actual
                            </span>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default EstadisticasDashboard;