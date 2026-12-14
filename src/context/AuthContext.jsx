import React, { createContext, useContext, useState } from 'react'
import { useNavigate } from 'react-router'
import { NumerosContext } from './NumerosContext.jsx'
import Swal from 'sweetalert2'
import { fetchConCsrf } from '../utils/csrf.js'

export const AuthContext = createContext()

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState('')
    const [password, setPassword] = useState('')
    const { setIsAuth, setCurrentUser } = useContext(NumerosContext)
    const navigate = useNavigate()
    const [isLoading, setIsLoading] = useState(false)
    const [errors, setErrors] = useState({})
    const [isDoorOpening, setIsDoorOpening] = useState(false)

    const apiUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

    const handleSubmit = async (e) => {
        e.preventDefault();

        const cleanUser = user.trim().toLowerCase();
        const cleanPassword = password.trim();

        let validationErrors = {};
        if (!cleanUser) validationErrors.user = 'Usuario es requerido';
        if (!cleanPassword) validationErrors.password = 'Contraseña es requerida';

        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            return;
        }

        setIsLoading(true);
        setErrors({});

        try {
            const res = await fetchConCsrf(`${apiUrl}/usuarios/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ usuario: cleanUser, contrasena: cleanPassword })
            });

            if (!res.ok) {
                if (res.status === 502 || res.status === 503) {
                    Swal.fire(
                        'Servidor iniciando',
                        'El servidor está despertando. Por favor, reintentá en 10 segundos.',
                        'info'
                    );
                    return;
                }

                const errorMessage = await res.text();
                Swal.fire({
                    icon: 'error',
                    title: 'Error',
                    text: errorMessage || 'Credenciales incorrectas o error en la autenticación',
                    confirmButtonColor: '#007bff'
                });
                return;
            }

            const sesion = await fetch(`${apiUrl}/usuarios/me`, { credentials: 'include' });
            if (!sesion.ok) {
                throw new Error(`No se pudo verificar la sesión (HTTP ${sesion.status}).`);
            }
            const usuarioActual = await sesion.json();
            if (!usuarioActual?.usuario) {
                throw new Error('El backend no devolvió un usuario válido para la sesión.');
            }

            setErrors({});
            setIsAuth(true);
            setCurrentUser(usuarioActual);
            localStorage.setItem('isAuth', 'true');
            localStorage.setItem('usuario', usuarioActual.usuario);
            localStorage.setItem('usuarioId', usuarioActual.id ?? '');
            localStorage.setItem('privilegio', usuarioActual.privilegio || '');
            localStorage.setItem('asignacion', usuarioActual.asignacion || '');
            localStorage.setItem(
                'habilitacionPublica',
                String(usuarioActual.habilitacionPublica === true || usuarioActual.habilitacionPublica === 'true' || usuarioActual.habilitacionPublica === 1 || usuarioActual.habilitacionPublica === '1')
            );
            localStorage.setItem(
                'conductor',
                String(usuarioActual.conductor === true || usuarioActual.conductor === 'true' || usuarioActual.conductor === 1 || usuarioActual.conductor === '1')
            );

            setIsDoorOpening(true);
            setTimeout(() => {
                setIsDoorOpening(false);
                navigate('/');
            }, 2500);

        } catch (err) {
            console.error("Error crítico en el login:", err);
            Swal.fire({
                icon: 'error',
                title: 'No se pudo iniciar sesión',
                text: 'No se pudo validar la solicitud con el servidor. Verifica tu conexión e inténtalo nuevamente.',
                confirmButtonColor: '#007bff'
            });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthContext.Provider value={{
            user, setUser,
            password, setPassword,
            errors, setErrors,
            isLoading,
            isDoorOpening,
            handleSubmit
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    return useContext(AuthContext);
};