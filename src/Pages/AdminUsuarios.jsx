import React, { useState, useEffect, useContext, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Swal from 'sweetalert2';
import { fetchConCsrf } from '../utils/csrf';
import { esSoporte } from '../utils/permisos';
import { traerTodosLosUsuarios } from '../utils/usuarios';
import { NumerosContext } from '../context/NumerosContext';

const estaHabilitado = (valor) => valor === true || valor === 'true' || valor === 1 || valor === '1';

const formularioVacio = () => ({
    nombre: '',
    apellido: '',
    usuario: '',
    telefono: '',
    contrasena: 'prueba123',
    privilegio: 'ROLE_PUB',
    asignacion: '',
    grupo: '',
    carrito: false,
    banner: false,
    habilitacionPublica: false,
    conductor: false
});

const crearFormularioUsuario = (user) => ({
    nombre: user.nombre || '',
    apellido: user.apellido || '',
    usuario: user.usuario || '',
    telefono: user.telefono || '',
    contrasena: 'prueba123',
    privilegio: user.privilegio || 'ROLE_PUB',
    asignacion: user.asignacion || '',
    grupo: user.grupo || '',
    carrito: estaHabilitado(user.carrito),
    banner: estaHabilitado(user.banner),
    habilitacionPublica: estaHabilitado(user.habilitacionPublica),
    conductor: estaHabilitado(user.conductor)
});

const asignacionesDisponibles = [
    { value: 'soporte', label: 'Soporte' },
    { value: 'publica', label: 'Pública' },
    { value: 'territorios', label: 'Territorios' },
    { value: 'servicio', label: 'Servicio' },
    { value: 'telefonica', label: 'Telefónica' },
    { value: 'territorios telefonicos/personales', label: 'Territorios telefónicos/personales' },
 
];
const gruposDisponibles = ['Grupo 1', 'Grupo 2', 'Grupo 3', 'Grupo 4', 'Grupo 5'];

const AdminUsuarios = () => {
    const { currentUser, setCurrentUser } = useContext(NumerosContext);
  
    const [usuarios, setUsuarios] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorCarga, setErrorCarga] = useState('');
    const [clickAgregar, setClickAgregar] = useState(false);
    const [usuarioEditando, setUsuarioEditando] = useState(null);
    const [filtroGrupo, setFiltroGrupo] = useState('todos');
    const [filtroPrivilegio, setFiltroPrivilegio] = useState('todos');
    const [paginaUsuarios, setPaginaUsuarios] = useState(1);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    // Form state
    const [formData, setFormData] = useState(formularioVacio);
    const [filtroInventario, setFiltroInventario] = useState('todos');

    const api = import.meta.env.VITE_API_URL;

    const loggedInUsername = currentUser?.usuario || '';
    const puedeGestionarUsuarios = currentUser?.privilegio === 'ROLE_ANC' ||
        esSoporte(currentUser?.asignacion);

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

    const cargarUsuarios = useCallback(async () => {
        setLoading(true);
        setErrorCarga('');
        try {
            if (!puedeGestionarUsuarios) {
                const response = await fetch(`${api}/usuarios/me`, { credentials: 'include' });
                if (!response.ok) {
                    throw new Error(`No se pudo cargar el perfil (HTTP ${response.status}).`);
                }
                const loggedUser = await response.json();
                if (!loggedUser?.usuario) {
                    throw new Error('El backend no devolvió un perfil válido.');
                }
                setUsuarios([loggedUser]);
                setUsuarioEditando(loggedUser);
                setFormData(crearFormularioUsuario(loggedUser));
                return;
            }

            const data = await traerTodosLosUsuarios(api);
            setUsuarios(data);
        } catch (error) {
            console.error('Error al cargar usuarios', error);
            setErrorCarga(error.message || 'No se pudieron cargar los usuarios.');
        } finally {
            setLoading(false);
        }
    }, [api, puedeGestionarUsuarios]);

    useEffect(() => {
        cargarUsuarios();
    }, [cargarUsuarios]);

    const handleInputChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleAgregar = async (e) => {
        e.preventDefault();

        if (!formData.nombre.trim() || !formData.apellido.trim() || !formData.usuario.trim() || !formData.telefono.trim() || !formData.contrasena.trim()) {
            Toast.fire({ icon: 'warning', title: 'Por favor, no dejes campos obligatorios en blanco.' });
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await fetchConCsrf(`${api}/usuarios/crear`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify(formData)
            });

            if (response.ok) {
                Toast.fire({
                    icon: 'success',
                    title: 'Usuario agregado con éxito'
                });
                setFormData(formularioVacio());
                setClickAgregar(false);
                cargarUsuarios();
            } else {
                Toast.fire({
                    icon: 'error',
                    title: 'Error al agregar usuario'
                });
            }
        } catch (error) {
            console.error('Error al crear usuario', error);
            Toast.fire({
                icon: 'error',
                title: 'Error de conexión'
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEditar = async (e) => {
        e.preventDefault();

        if (!formData.nombre.trim() || !formData.apellido.trim() || !formData.usuario.trim() || !formData.telefono.trim()) {
            Toast.fire({ icon: 'warning', title: 'Por favor, no dejes campos obligatorios en blanco.' });
            return;
        }

        setIsSubmitting(true);
        try {
            const datosEdicion = { ...formData };
            delete datosEdicion.contrasena;
            const response = await fetchConCsrf(`${api}/usuarios/editar/${usuarioEditando.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({ ...usuarioEditando, ...datosEdicion })
            });

            if (response.ok) {
                if (usuarioEditando.usuario === loggedInUsername && formData.usuario !== loggedInUsername) {
                    localStorage.setItem('usuario', formData.usuario);
                }
                if (usuarioEditando.usuario === loggedInUsername) {
                    setCurrentUser(previous => ({ ...previous, ...formData }));
                    localStorage.setItem('usuario', formData.usuario);
                    localStorage.setItem('privilegio', formData.privilegio || '');
                    localStorage.setItem('asignacion', formData.asignacion || '');
                    localStorage.setItem('habilitacionPublica', String(formData.habilitacionPublica));
                    localStorage.setItem('conductor', String(formData.conductor));
                }
                Toast.fire({
                    icon: 'success',
                    title: 'Usuario editado con éxito'
                });

                // Only reset the form if the user is ANC, otherwise keep them on the edit form
                if (puedeGestionarUsuarios) {
                    setFormData(formularioVacio());
                    setUsuarioEditando(null);
                }
                cargarUsuarios();
            } else {
                Toast.fire({
                    icon: 'error',
                    title: 'Error al editar usuario'
                });
            }
        } catch (error) {
            console.error('Error al editar usuario', error);
            Toast.fire({
                icon: 'error',
                title: 'Error de conexión'
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const eliminarUsuario = async (id) => {
        const result = await Swal.fire({
            title: '¿Estás seguro?',
            text: "Deseas eliminar este usuario? Esta acción no se puede revertir.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#0d6efd',
            cancelButtonColor: '#dc3545',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;

        setDeletingId(id);
        try {
            const response = await fetchConCsrf(`${api}/usuarios/borrar/${id}`, {
                method: 'DELETE',
                credentials: 'include'
            });
            if (response.ok) {
                Toast.fire({
                    icon: 'success',
                    title: 'Usuario eliminado con éxito'
                });
                cargarUsuarios();
            } else {
                Toast.fire({
                    icon: 'error',
                    title: 'Error al eliminar usuario'
                });
            }
        }
        catch (error) {
            console.error('Error al eliminar usuario', error);
            Toast.fire({
                icon: 'error',
                title: 'Error de conexión'
            });
        } finally {
            setDeletingId(null);
        }
    };

    const abrirFormularioEditar = (user) => {
        setUsuarioEditando(user);
        setFormData(crearFormularioUsuario(user));
        setClickAgregar(false);
    };

    const cancelarEdicion = () => {
        setUsuarioEditando(null);
        setFormData(formularioVacio());
    };

    const [busquedaUsuario, setBusquedaUsuario] = useState('');

    // 2. Dentro de usuariosFiltrados:
    const usuariosFiltrados = usuarios.filter(u => {
        if (busquedaUsuario.trim() !== '') {
            const q = busquedaUsuario.trim().toLowerCase();
            const coincide =
                (u.nombre && u.nombre.toLowerCase().includes(q)) ||
                (u.apellido && u.apellido.toLowerCase().includes(q)) ||
                (u.usuario && u.usuario.toLowerCase().includes(q)) ||
                (`${u.nombre || ''} ${u.apellido || ''}`.toLowerCase().includes(q));
            if (!coincide) return false;
        }

        if (filtroInventario === 'conCarrito' && !u.carrito) return false;
        if (filtroInventario === 'conBanner' && !u.banner) return false;
        if (filtroGrupo !== 'todos' && (u.grupo || '') !== filtroGrupo) return false;
        if (filtroPrivilegio !== 'todos' && u.privilegio !== filtroPrivilegio) return false;

        return true;
    });
    const usuariosPorPagina = 20;
    const totalPaginasUsuarios = Math.ceil(usuariosFiltrados.length / usuariosPorPagina);
    const paginaActualUsuarios = Math.min(paginaUsuarios, Math.max(totalPaginasUsuarios, 1));
    const usuariosVisibles = usuariosFiltrados.slice(
        (paginaActualUsuarios - 1) * usuariosPorPagina,
        paginaActualUsuarios * usuariosPorPagina
    );
    const gruposExistentes = [...new Set(usuarios.map(usuario => usuario.grupo).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'es'));

    useEffect(() => {
        setPaginaUsuarios(1);
    }, [busquedaUsuario, filtroInventario, filtroGrupo, filtroPrivilegio]);

    useEffect(() => {
        if (paginaUsuarios !== paginaActualUsuarios) setPaginaUsuarios(paginaActualUsuarios);
    }, [paginaActualUsuarios, paginaUsuarios]);

    return (
        <div className='container my-5'>
            <div className='card shadow-lg p-4'>
                <div className="d-flex justify-content-between align-items-center flex-wrap mb-4">
                    <h1 className="h2 mb-2 mb-md-0">{!puedeGestionarUsuarios ? 'Mi Perfil' : 'Gestión de Usuarios'}</h1>
                    <Link to="/admin" className='btn btn-secondary'>
                        Volver al Panel
                    </Link>
                </div>

                {puedeGestionarUsuarios && (
                    <div className='container-buttons d-grid gap-3 d-md-flex mt-3 mb-4'>
                        <button
                            className={`btn flex-fill fw-semibold ${!clickAgregar && !usuarioEditando ? 'btn-primary' : 'btn-outline-primary'}`}
                            onClick={() => { setClickAgregar(false); setUsuarioEditando(null); setFormData(formularioVacio()); }}
                        >
                            Lista de Usuarios
                        </button>
                        <button
                            className={`btn flex-fill fw-semibold ${clickAgregar && !usuarioEditando ? 'btn-success' : 'btn-outline-success'}`}
                            onClick={() => { setClickAgregar(true); setUsuarioEditando(null); setFormData(formularioVacio()); }}
                        >
                            Agregar Nuevo
                        </button>
                    </div>
                )}

                {puedeGestionarUsuarios && <hr />}

                {loading ? (
                    <div className="text-center py-4" role="status">Cargando datos...</div>
                ) : errorCarga ? (
                    <div className="alert alert-danger" role="alert">
                        <p className="mb-2">{errorCarga}</p>
                        <button type="button" className="btn btn-outline-danger btn-sm" onClick={cargarUsuarios}>
                            Reintentar
                        </button>
                    </div>
                ) : (
                    <>
                        {(!clickAgregar && !usuarioEditando && puedeGestionarUsuarios) && (
                            <div className="mb-4">
                                <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap">
                                    <h4 className="mb-0">Lista de Usuarios</h4>
                                    <div className="mt-2 mt-md-0 d-flex flex-column flex-sm-row align-items-start align-items-sm-center flex-wrap gap-2 w-100 w-md-auto">


                                        <div className="w-100 w-sm-auto">
                                            <input
                                                type="search"
                                                className="form-control form-control-sm"
                                                aria-label="Buscar usuarios por nombre o nombre de usuario"
                                                placeholder="Buscar por nombre o usuario..."
                                                value={busquedaUsuario}
                                                onChange={(e) => setBusquedaUsuario(e.target.value)}
                                            />
                                        </div>
                                        <div className="w-100 w-sm-auto mt-2 mt-sm-0">
                                            <label htmlFor="filtroInventario" className="me-2 fw-semibold text-muted small d-block d-sm-inline">Inventario:</label>
                                            <select
                                                id="filtroInventario"
                                                className="form-select form-select-sm w-100 w-sm-auto d-inline-block"
                                                value={filtroInventario}
                                                onChange={(e) => setFiltroInventario(e.target.value)}
                                            >
                                                <option value="todos">Todos</option>
                                                <option value="conCarrito">Con Carrito 🛒</option>
                                                <option value="conBanner">Con Banner 🏳️</option>
                                            </select>
                                        </div>
                                        <div className="w-100 w-sm-auto mt-2 mt-sm-0">
                                            <label htmlFor="filtroGrupo" className="me-2 fw-semibold text-muted small d-block d-sm-inline">Grupo:</label>
                                            <select
                                                id="filtroGrupo"
                                                className="form-select form-select-sm w-100 w-sm-auto d-inline-block"
                                                value={filtroGrupo}
                                                onChange={e => setFiltroGrupo(e.target.value)}
                                            >
                                                <option value="todos">Todos</option>
                                                <option value="">Sin grupo</option>
                                                {gruposExistentes.map(grupo => <option key={grupo} value={grupo}>{grupo}</option>)}
                                            </select>
                                        </div>
                                        <div className="w-100 w-sm-auto mt-2 mt-sm-0">
                                            <label htmlFor="filtroPrivilegio" className="me-2 fw-semibold text-muted small d-block d-sm-inline">Privilegio:</label>
                                            <select
                                                id="filtroPrivilegio"
                                                className="form-select form-select-sm w-100 w-sm-auto d-inline-block"
                                                value={filtroPrivilegio}
                                                onChange={e => setFiltroPrivilegio(e.target.value)}
                                            >
                                                <option value="todos">Todos</option>
                                                <option value="ROLE_PUB">PUB</option>
                                                <option value="ROLE_PR">PR</option>
                                                <option value="ROLE_SM">SM</option>
                                                <option value="ROLE_ANC">ANC</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                {/* Vista Desktop */}
                                <div className="table-responsive shadow-sm rounded d-none d-md-block">
                                    <table className="table table-hover table-striped align-middle mb-0">
                                        <thead className="table-light">
                                            <tr>
                                                <th className="text-body-secondary fw-semibold">Nombre</th>
                                                <th className="text-body-secondary fw-semibold">Apellido</th>
                                                <th className="text-body-secondary fw-semibold">Usuario</th>
                                                <th className="text-body-secondary fw-semibold">Teléfono</th>
                                                <th className="text-body-secondary fw-semibold text-center">Inv.</th>
                                                <th className="text-body-secondary fw-semibold text-center">Conductor</th>
                                                <th className="text-body-secondary fw-semibold">Privilegio</th>
                                                <th className="text-body-secondary fw-semibold">Asignación</th>
                                                <th className="text-body-secondary fw-semibold">Grupo</th>
                                                <th className="text-body-secondary fw-semibold text-center">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {usuariosVisibles.map(u => {
                                                const tieneNumero = u.telefono && u.telefono.trim() !== "";
                                                const numLimpiado = tieneNumero ? u.telefono.replace(/\D/g, '') : '';
                                                return (
                                                    <tr key={u.id}>
                                                        <td>{u.nombre}</td>
                                                        <td>{u.apellido}</td>
                                                        <td>{u.usuario}</td>
                                                        <td>
                                                            {tieneNumero ? (
                                                                <a
                                                                    href={`https://wa.me/${numLimpiado}?text=${encodeURIComponent(`Hola ${u.nombre}, `)}`}
                                                                    target="_blank" rel="noopener noreferrer"
                                                                    className="btn btn-sm btn-success rounded-pill fw-semibold shadow-sm px-2 py-0"
                                                                    title={u.telefono}
                                                                >
                                                                    <i className="bi bi-whatsapp"></i>
                                                                </a>
                                                            ) : (
                                                                <span className="text-muted small fst-italic">Sin tel</span>
                                                            )}
                                                        </td>
                                                        <td className="text-center">
                                                            {u.carrito && <span title="Tiene Carrito" className="me-1">🛒</span>}
                                                            {u.banner && <span title="Tiene Banner">🏳️</span>}
                                                        </td>
                                                        <td className="text-center">
                                                            {estaHabilitado(u.conductor) ? <span className="badge bg-success">Sí</span> : <span className="text-muted">No</span>}
                                                        </td>
                                                        <td><span className="badge bg-secondary">{u.privilegio}</span></td>
                                                        <td>{u.asignacion ? <span className="badge bg-info text-body text-capitalize">{u.asignacion}</span> : <span className="text-muted small fst-italic">Ninguna</span>}</td>
                                                        <td>{u.grupo ? <span className="badge border border-primary text-primary">{u.grupo}</span> : <span className="text-muted small">-</span>}</td>
                                                        <td className="text-center">
                                                            <button className="btn btn-sm btn-primary me-2" onClick={() => abrirFormularioEditar(u)}>
                                                                <i className="bi bi-pencil"></i> Editar
                                                            </button>
                                                            {puedeGestionarUsuarios && u.usuario !== loggedInUsername && (
                                                                <button className="btn btn-sm btn-danger" onClick={() => eliminarUsuario(u.id)} disabled={deletingId === u.id}>
                                                                    {deletingId === u.id ? <span className="spinner-border spinner-border-sm"></span> : <i className="bi bi-trash"></i>}
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                            {usuariosVisibles.length === 0 && (
                                                <tr>
                                                    <td colSpan="11" className="text-center py-4 text-muted">No se encontraron usuarios.</td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Vista Mobile */}
                                <div className="d-md-none">
                                    {usuariosVisibles.map(u => {
                                        const tieneNumero = u.telefono && u.telefono.trim() !== "";
                                        const numLimpiado = tieneNumero ? u.telefono.replace(/\D/g, '') : '';
                                        return (
                                            <div key={u.id} className="card shadow-sm mb-3">
                                                <div className="card-body">
                                                    <div className="d-flex justify-content-between align-items-start mb-2 flex-wrap gap-2">
                                                        <h5 className="card-title mb-0 text-primary fw-bold text-break" style={{ maxWidth: '100%' }}>{u.usuario}</h5>
                                                        <div className="d-flex flex-wrap gap-1">
                                                            <span className="badge bg-secondary">{u.privilegio}</span>
                                                            {estaHabilitado(u.conductor) && <span className="badge bg-success">Conductor</span>}
                                                            {u.asignacion && <span className="badge bg-info text-body text-capitalize">{u.asignacion}</span>}
                                                            {u.grupo && <span className="badge border border-primary text-primary">{u.grupo}</span>}
                                                        </div>
                                                    </div>
                                                    <p className="card-text mb-1 text-muted small">
                                                        <strong>Nombre:</strong> {u.nombre} {u.apellido}
                                                    </p>
                                                    <div className="d-flex justify-content-between align-items-center mb-3">
                                                        <p className="card-text mb-0 text-muted small">
                                                            <strong>ID:</strong> {u.id} {u.carrito && '🛒'} {u.banner && '🏳️'}
                                                        </p>
                                                        {tieneNumero && (
                                                            <a
                                                                href={`https://wa.me/${numLimpiado}?text=${encodeURIComponent(`Hola ${u.nombre}, `)}`}
                                                                target="_blank" rel="noopener noreferrer"
                                                                className="btn btn-sm btn-success rounded-pill fw-semibold shadow-sm px-2 py-0"
                                                                title={u.telefono}
                                                            >
                                                                <i className="bi bi-whatsapp"></i> Wpp
                                                            </a>
                                                        )}
                                                    </div>
                                                    <div className="d-flex gap-2">
                                                        <button className="btn btn-outline-primary btn-sm flex-fill fw-semibold" onClick={() => abrirFormularioEditar(u)}>
                                                            <i className="bi bi-pencil"></i> Editar
                                                        </button>
                                                        {puedeGestionarUsuarios && u.usuario !== loggedInUsername && (
                                                            <button className="btn btn-outline-danger btn-sm flex-fill fw-semibold" onClick={() => eliminarUsuario(u.id)} disabled={deletingId === u.id}>
                                                                {deletingId === u.id ? <><span className="spinner-border spinner-border-sm me-1"></span> Borrando...</> : <><i className="bi bi-trash"></i> Eliminar</>}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {usuariosVisibles.length === 0 && (
                                        <div className="text-center py-4 text-muted border rounded shadow-sm bg-body">
                                            No se encontraron usuarios.
                                        </div>
                                    )}
                                </div>
                                {totalPaginasUsuarios > 1 && (
                                    <nav className="d-flex justify-content-center mt-3" aria-label="Paginación de usuarios">
                                        <ul className="pagination pagination-sm">
                                            <li className={`page-item ${paginaActualUsuarios === 1 ? 'disabled' : ''}`}>
                                                <button
                                                    className="page-link"
                                                    disabled={paginaActualUsuarios === 1}
                                                    onClick={() => setPaginaUsuarios(paginaActualUsuarios - 1)}
                                                >
                                                    Anterior
                                                </button>
                                            </li>
                                            <li className="page-item active">
                                                <span className="page-link" aria-current="page">{paginaActualUsuarios} / {totalPaginasUsuarios}</span>
                                            </li>
                                            <li className={`page-item ${paginaActualUsuarios === totalPaginasUsuarios ? 'disabled' : ''}`}>
                                                <button
                                                    className="page-link"
                                                    disabled={paginaActualUsuarios === totalPaginasUsuarios}
                                                    onClick={() => setPaginaUsuarios(paginaActualUsuarios + 1)}
                                                >
                                                    Siguiente
                                                </button>
                                            </li>
                                        </ul>
                                    </nav>
                                )}
                            </div>
                        )}

                        {(clickAgregar || usuarioEditando) && (
                            <form onSubmit={usuarioEditando ? handleEditar : handleAgregar} className="mt-4">
                                <h4 className="mb-3">{usuarioEditando ? (puedeGestionarUsuarios ? 'Editar Usuario' : 'Editar Mi Perfil') : 'Nuevo Usuario'}</h4>
                                <div className="row g-3">
                                    <div className="col-12 col-md-6">
                                        <label htmlFor="usuarioNombre" className="form-label">Nombre</label>
                                        <input
                                            id="usuarioNombre"
                                            type="text"
                                            className="form-control"
                                            name="nombre"
                                            value={formData.nombre}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>
                                    <div className="col-12 col-md-6">
                                        <label htmlFor="usuarioApellido" className="form-label">Apellido</label>
                                        <input
                                            id="usuarioApellido"
                                            type="text"
                                            className="form-control"
                                            name="apellido"
                                            value={formData.apellido}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>
                                    <div className="col-12 col-md-6">
                                        <label htmlFor="usuarioNombreUsuario" className="form-label">Usuario</label>
                                        <input
                                            id="usuarioNombreUsuario"
                                            type="text"
                                            className="form-control"
                                            name="usuario"
                                            value={formData.usuario}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>
                                    <div className="col-12 col-md-6">
                                        <label htmlFor="usuarioTelefono" className="form-label">Teléfono</label>
                                        <input
                                            id="usuarioTelefono"
                                            type="text"
                                            className="form-control"
                                            name="telefono"
                                            placeholder="Ej: 1139562904"
                                            value={formData.telefono}
                                            onChange={handleInputChange}
                                            required
                                        />
                                    </div>
                                    {!usuarioEditando && (
                                        <div className="col-12 col-md-6">
                                            <label htmlFor="usuarioContrasena" className="form-label">Contraseña inicial</label>
                                            <input
                                                id="usuarioContrasena"
                                                type="password"
                                                className="form-control"
                                                name="contrasena"
                                                value={formData.contrasena}
                                                onChange={handleInputChange}
                                                autoComplete="new-password"
                                                required 
                                                disabled
                                            />
                                        </div>
                                    )}
                                    <div className="col-12 col-md-6">
                                        <label htmlFor="usuarioPrivilegio" className="form-label">Privilegio</label>
                                        <select
                                            id="usuarioPrivilegio"
                                            className="form-select"
                                            name="privilegio"
                                            value={formData.privilegio}
                                            onChange={handleInputChange}
                                            required
                                            disabled={!puedeGestionarUsuarios}
                                        >
                                            <option value="ROLE_PUB">PUB</option>
                                            <option value="ROLE_SM">SM</option>
                                            <option value="ROLE_ANC">ANC</option>
                                            <option value="ROLE_PR">PR</option>
                                        </select>
                                    </div>
                                    <div className="col-12 col-md-6">
                                        <label htmlFor="usuarioAsignacion" className="form-label">Asignación</label>
                                        <select
                                            id="usuarioAsignacion"
                                            className="form-select"
                                            name="asignacion"
                                            value={formData.asignacion}
                                            onChange={handleInputChange}
                                            disabled={!puedeGestionarUsuarios}
                                        >
                                            <option value="">Ninguna</option>
                                            {formData.asignacion && !asignacionesDisponibles.some(option => option.value === formData.asignacion) && (
                                                <option value={formData.asignacion}>{formData.asignacion}</option>
                                            )}
                                            {asignacionesDisponibles.map(option => (
                                                <option key={option.value} value={option.value}>{option.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="col-12 col-md-6">
                                        <label htmlFor="usuarioGrupo" className="form-label">Grupo de Servicio</label>
                                        <select
                                            id="usuarioGrupo"
                                            className="form-select"
                                            name="grupo"
                                            value={formData.grupo}
                                            onChange={handleInputChange}
                                            disabled={!puedeGestionarUsuarios}
                                        >
                                            <option value="">Ninguno</option>
                                            {formData.grupo && !gruposDisponibles.includes(formData.grupo) && (
                                                <option value={formData.grupo}>{formData.grupo}</option>
                                            )}
                                            <option value="Grupo 1">Grupo 1</option>
                                            <option value="Grupo 2">Grupo 2</option>
                                            <option value="Grupo 3">Grupo 3</option>
                                            <option value="Grupo 4">Grupo 4</option>
                                            <option value="Grupo 5">Grupo 5</option>
                                        </select>
                                    </div>
                                    <div className="col-12 d-flex flex-wrap gap-3">
                                        <div className="form-check form-switch">
                                            <input className="form-check-input" type="checkbox" name="carrito" id="checkCarrito" checked={formData.carrito} onChange={(e) => setFormData({ ...formData, carrito: e.target.checked })} />
                                            <label className="form-check-label" htmlFor="checkCarrito">Tiene Carrito 🛒</label>
                                        </div>
                                        <div className="form-check form-switch">
                                            <input className="form-check-input" type="checkbox" name="banner" id="checkBanner" checked={formData.banner} onChange={(e) => setFormData({ ...formData, banner: e.target.checked })} />
                                            <label className="form-check-label" htmlFor="checkBanner">Tiene Banner 🏳️</label>
                                        </div>
                                        <div className="form-check form-switch">
                                            <input
                                                className="form-check-input border-primary"
                                                type="checkbox"
                                                name="habilitacionPublica"
                                                id="checkHabilitacion"
                                                checked={formData.habilitacionPublica}
                                                onChange={(e) => setFormData({ ...formData, habilitacionPublica: e.target.checked })}
                                                disabled={!puedeGestionarUsuarios}
                                            />
                                            <label className="form-check-label fw-semibold text-primary" htmlFor="checkHabilitacion">Apto Pública 🌟</label>
                                        </div>
                                        <div className="form-check form-switch">
                                            <input
                                                className="form-check-input border-success"
                                                type="checkbox"
                                                name="conductor"
                                                id="checkConductor"
                                                checked={formData.conductor}
                                                onChange={(e) => setFormData({ ...formData, conductor: e.target.checked })}
                                                disabled={!puedeGestionarUsuarios}
                                            />
                                            <label className="form-check-label fw-semibold text-success" htmlFor="checkConductor">Conductor</label>
                                        </div>
                                    </div>
                                </div>
                                <div className="d-grid d-sm-flex gap-2 mt-3">
                                    <button type="submit" className={`btn ${usuarioEditando ? 'btn-primary' : 'btn-success'}`} disabled={isSubmitting}>
                                        {isSubmitting ? (
                                            <><span className="spinner-border spinner-border-sm me-2"></span> Cargando...</>
                                        ) : (
                                            usuarioEditando ? 'Guardar Cambios' : 'Agregar Usuario'
                                        )}
                                    </button>
                                    {usuarioEditando && puedeGestionarUsuarios && (
                                        <button type="button" className="btn btn-secondary" onClick={cancelarEdicion}>
                                            Cancelar
                                        </button>
                                    )}
                                </div>
                            </form>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default AdminUsuarios;
