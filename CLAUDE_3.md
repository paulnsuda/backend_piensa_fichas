# Fichas Técnicas Gastronómicas — Especificación v2

Aplicación web para la carrera de Gastronomía del Instituto Superior Tecnológico Sudamericano.
Los estudiantes elaboran fichas técnicas estandarizadas (receta + costos) dentro de prácticas
que habilita su profesor. Este archivo es la fuente de verdad del modelo: si el código actual
contradice algo de aquí, manda este documento.

- Frontend: Angular 19 (standalone components, Tailwind) — repo `frontend_piensa_fichas`, desplegado en Vercel.
- Backend: NestJS 11 + TypeORM + PostgreSQL — repo `backend_piensa_fichas`, desplegado en Railway.
- Idioma de la UI: español. Todas las cantidades en **kg** (sólidos) o **L** (líquidos). Nunca gramos.

---

## 1. Autenticación

- Solo **Iniciar sesión con Google** (Google Identity Services). No hay registro ni login con contraseña.
- Flujo: el frontend obtiene el `credential` (ID token de Google) → `POST /auth/google` → el backend lo
  verifica con `google-auth-library` (`audience = GOOGLE_CLIENT_ID`), exige `email_verified` y
  `hd === ALLOWED_DOMAIN` → crea o actualiza el usuario → devuelve el JWT propio de la app.
- Primer ingreso de cualquier persona = rol `estudiante`.
- Correos listados en `ADMIN_EMAILS` (separados por coma) reciben rol `admin` al ingresar.
- El admin asigna el rol `profesor` desde la app.
- `ALLOWED_DOMAIN` es obligatorio: el backend no arranca sin él.
- Login de desarrollo: `POST /auth/dev-login` solo existe con `DEV_LOGIN=true` y `NODE_ENV` distinto de
  production. Con `DEV_LOGIN=true` y `NODE_ENV=production` el backend no arranca.
- Variables de entorno backend: `DB_*`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `ALLOWED_DOMAIN`, `ADMIN_EMAILS`, `NODE_ENV`, `DEV_LOGIN` (solo local).
- Frontend: `environment.googleClientId` (es público, se puede commitear) y `environment.devLogin` (false en producción).

## 2. Roles

| Rol | Puede |
|---|---|
| **admin** | Crear/editar cursos (nombre, paralelo, período, profesor). Ver usuarios y cambiar su rol. Cambiar el curso de un estudiante. |
| **profesor** | Mantener el catálogo de ingredientes (CRUD + importar Excel). Crear plantillas de subficha. Crear prácticas para SUS cursos. Ver fichas entregadas de SUS estudiantes. Calificar (0–10) y dejar observaciones; puede corregir la nota. Imprimir. |
| **estudiante** | Elegir su curso (uno solo). Registrar "Mis ingredientes" (pruebas de rendimiento). Llenar y entregar fichas de las prácticas de su curso. Ver sus fichas entregadas. Imprimir. |

- Un curso tiene **un** profesor; un profesor puede tener **varios** cursos.
- Un estudiante pertenece a **un solo** curso. Lo elige de una lista la primera vez que entra
  (si no tiene curso, la app lo obliga a elegir antes de continuar). Después solo el admin puede cambiarlo.
- No existen fichas libres: el estudiante solo crea fichas dentro de una práctica.
- Las fichas son **individuales**: cada estudiante entrega la suya. Si el profesor permite trabajar en pareja,
  cada integrante entrega su propia ficha.
- No existen módulos de Compras, Inventario ni Proveedores.

## 3. Entidades

### Usuario
`id, email (único), nombre, fotoUrl, googleId (único), rol (admin|profesor|estudiante, default estudiante), curso (nullable, solo estudiantes), createdAt`

### Curso
`id, nombre, paralelo, periodo (ej. "2026-2"), profesor (Usuario rol profesor), activo (bool)`

### IngredienteCatalogo (lo mantiene el profesor)
`id, nombre, nombreNormalizado (único), grupo (enum), unidad (kg|L), activo`
- Sin precio. Es la lista base que todos usan.
- Nombre único sin distinguir mayúsculas, minúsculas ni tildes. Se muestra tal como se escribió.
- No se borra: se activa o desactiva. Los estudiantes solo ven los activos.
- Importable desde Excel con el formato de la "Base de Datos" de la profesora. Se leen solo las columnas
  GRUPO, INGREDIENTE FINAL y, si existe, UNIDAD DE MEDIDA (las demás se ignoran).
  - El grupo puede venir en cada fila o como fila de encabezado (fila que solo tiene GRUPO).
  - Las filas que empiezan con `*` son leyenda y se saltan.
  - Si no hay columna UNIDAD DE MEDIDA: los ingredientes nuevos entran en kg con un aviso y los existentes conservan su unidad.
  - Importación en dos pasos: vista previa y confirmación. Se importan las filas válidas y se reportan los errores por fila.

### PruebaRendimiento — "Mis ingredientes" (del estudiante)
`id, estudiante, ingrediente (IngredienteCatalogo), presentacionCompra, proveedor (texto libre),
precioKg, pesoBruto (default 1), pesoNeto, pesoDesperdicio, pesoSubproducto, observaciones, createdAt`
- Pesos con 4 decimales (hay valores como 0.0002 kg). El peso bruto no siempre es 1 (ej. 0.6, 9, 0.25).
- Calculados: `rendimiento`, `factorCorreccion`, `costoKgFinal` y los equivalentes a 1 kg (ver fórmulas).
- El estudiante la reutiliza en varias fichas. Si el precio cambia, registra una nueva prueba.
- Puede tener varias pruebas del mismo ingrediente; por defecto se usa la más reciente.
- Proveedor: texto libre con autocompletado de los proveedores que ese estudiante ya escribió.

### SubfichaPlantilla (la crea el profesor)
`id, profesor, nombre (ej. "Ensalada"), tipoPlato, ingredientes (lista de IngredienteCatalogo)`
- Solo define QUÉ ingredientes lleva. El estudiante costea todo.

### Practica
`id, curso, profesor, nombre (ej. "Seco de pollo"), descripcion, fechaLimite (fecha y hora),
ingredientes (lista de IngredienteCatalogo), subfichas (lista de SubfichaPlantilla), createdAt`
- El profesor NO define cantidades.
- El estudiante NO puede agregar ingredientes que no estén en la práctica (o en la subficha).

### Ficha
`id, estudiante, practica, subfichaPlantilla (nullable: si no es null, esta ficha es una subficha),
fichaPadre (nullable), nombre, tipoPlato (enum), tamanoPorcionKg, multiplicadorPvp (default 3),
tecnicasCorte (lista: ingrediente + técnica), procesos (lista: ingrediente + técnica + tiempo + temperatura),
equiposUtensilios (texto), pasos (lista ordenada de textos), observaciones, fotoUrl (nullable, pendiente),
estado (borrador|entregada|revisada), entregadaEn, atrasada (bool), calificacion (0–10, 2 decimales, nullable),
observacionProfesor, revisadaEn,
costoReceta, pesoTotal, numPorciones, costoPorcion, pvp, costoKgElaboracion   ← guardados al entregar`
- El estudiante ingresa el tamaño de porción (kg); las raciones (`numPorciones`) **se calculan**, no se ingresan.
- Una entrega de práctica = 1 ficha principal + 1 ficha por cada subficha de la práctica.
- "Chef" en la impresión = nombre del estudiante (fichas individuales).

### FichaIngrediente (línea de la ficha)
`id, ficha, ingrediente (IngredienteCatalogo, nullable), subficha (Ficha, nullable), prueba (PruebaRendimiento, nullable),
cantidadKg (4 decimales),
snapshot al entregar: nombreIngrediente, unidad, presentacionCompra, proveedor, precioKg, factorCorreccion, costoKgFinal, subtotal, gramajeBrutoComprar`
- Línea de ingrediente: usa una PruebaRendimiento del estudiante.
- Línea de subficha: usa el `costoKgElaboracion` de la ficha-subficha del mismo estudiante, con factor 1 y
  presentación = nombre de la subficha.

## 4. Fórmulas (formato de la profesora de Gastronomía, verificado con su Excel y sus fichas de ejemplo)

Prueba de rendimiento:
- `rendimiento % = pesoNeto / pesoBruto × 100`
- `factorCorreccion = pesoBruto / pesoNeto`
- `costoKgFinal = (precioKg × pesoBruto − pesoSubproducto × precioKg) / pesoNeto`
- Equivalentes a 1 kg (solo para mostrar, como en la base de datos de la profesora):
  `netoEquivalente = pesoNeto / pesoBruto`, `desperdicioEquivalente = pesoDesperdicio / pesoBruto`,
  `subproductoEquivalente = pesoSubproducto / pesoBruto`.
- Validación: `pesoNeto + pesoDesperdicio + pesoSubproducto = pesoBruto` (tolerancia 0.001 kg); todos ≥ 0; pesoNeto > 0; pesoBruto > 0.

Ficha:
- `subtotal = cantidadKg × costoKgFinal`
- `gramajeBrutoComprar = cantidadKg × factorCorreccion`
- `costoReceta = Σ subtotal`
- `pesoTotal = Σ cantidadKg`
- `numPorciones = pesoTotal / tamanoPorcionKg` (calculado, como en el Excel oficial)
- `costoPorcion = costoReceta / numPorciones` (equivale a `tamanoPorcionKg × costoKgElaboracion`)
- `pvp = costoPorcion × multiplicadorPvp`
- `costoKgElaboracion = costoReceta / pesoTotal` (es el costoKgFinal de una subficha usada como ingrediente)
- Validación: tamanoPorcionKg > 0 y pesoTotal > 0 para poder entregar.
- Redondeo al mostrar: montos a 2 decimales; cantidades y pesos hasta 4 decimales; raciones a 2 decimales.
  Los cálculos internos no se redondean.
- Ejemplo de control (PDF de la profesora, "Filet Mignon de Cerdo"): pesoTotal 0.320, tamaño 0.25,
  costoReceta 1.61 → raciones 1.28, costo por plato 1.26, PVP 3.77, costo kg elaboración 5.02.
- Los cálculos viven en UN solo lugar del backend (servicio de costeo) y el frontend solo muestra
  una vista previa con la misma lógica (util compartida). Al guardar/entregar, manda el backend.

## 5. Estados y reglas de la ficha

- **borrador**: editable por el estudiante; los costos se calculan en vivo con sus pruebas actuales.
- **entregada**: al entregar se copian los valores (snapshot) y la ficha queda **inmutable para todos**
  (estudiante, profesor, admin). Si `entregadaEn > practica.fechaLimite` → `atrasada = true` (se permite entregar).
  La ficha principal y sus subfichas se entregan juntas.
- **revisada**: el profesor puso nota y observaciones. Puede corregir la nota y la observación;
  el contenido de la ficha nunca cambia.
- El profesor solo ve fichas **entregadas o revisadas** de estudiantes de sus cursos, nunca borradores.
- Navegación del profesor: Curso → Práctica → lista de estudiantes con estado (pendiente / entregada / atrasada / revisada) → ficha.

## 6. Listas desplegables (enums)

- Tipo de plato: Plato fuerte, Degustación, Entrada, Sopa, Ensalada, Postre, Guarnición, Salsa, Aderezo, Proteína, Decoración, Bebida, Otros.
- Grupo de ingrediente: Cárnicos, Lácteos, Pescados y mariscos, Frutas, Hortalizas, Abarrotes, Otros.
  En la importación, "Carnes" equivale a Cárnicos.
- Unidad: kg, L.

## 7. Impresión

Formato del instituto, dos páginas: (1) Ficha técnica: encabezado "INSTITUTO DE TECNOLOGÍAS SUDAMERICANO",
nombre, tipo de plato, foto, ingredientes (cant., und., nombre), mise en place (técnicas de corte por ingrediente;
ingrediente / técnica, tiempo, temperatura), equipos y utensilios, preparación (pasos numerados), observaciones.
(2) Costos: chef, tipo de plato, tamaño de porción, raciones (calculadas), costo por plato,
tabla Nº / cant. / und. / ingrediente / costo por kilo / costo receta / presentación / gramaje bruto por comprar /
factor de corrección, peso total, costo de receta, PVP sugerido y costo por kilo de elaboración.
Referencia visual: `fichas_gastronómicas_ejemplos.pdf` (fichas aprobadas por la profesora).

## 8. Convenciones

- Validar permisos SIEMPRE en el backend (decorador `@Roles` + verificación de pertenencia al curso).
- DTOs con class-validator; números como `number`, nunca strings.
- Columnas numéricas: pesos y cantidades `numeric(12,4)`; montos `numeric(12,4)` internamente y 2 decimales al mostrar.
- `password` y datos sensibles nunca en respuestas.
- Sin `alert()`/`confirm()` nativos en el frontend: usar `ToastService` y `ConfirmDialogComponent`.
- Cada fase termina con `npm run build` (backend) o `ng build` (frontend) sin errores.
