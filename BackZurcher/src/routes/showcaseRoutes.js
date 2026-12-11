// 🎬 Portafolio para ventas (/our-work)
const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/isAuth');
const { allowRoles } = require('../middleware/byRol');
const multer = require('multer');
const c = require('../controllers/showcaseController');

// Fotos subidas desde el panel (servicios / antes y después): en memoria, hasta 10 de 20 MB
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 10 } });

// Públicas (las ve el cliente)
router.get('/', c.getShowcase);
router.get('/link/:code', c.getLink);
router.post('/link/:code/view', c.registerView);

// Administración
const SHARE = ['owner', 'admin', 'recept', 'sales_rep'];
const CURATE = ['owner', 'admin'];

router.get('/admin/items', verifyToken, allowRoles(SHARE), c.listItems);
router.put('/admin/items', verifyToken, allowRoles(CURATE), c.saveItem);
router.post('/admin/upload', verifyToken, allowRoles(CURATE), upload.array('files', 10), c.uploadPhotos);
router.get('/admin/works', verifyToken, allowRoles(CURATE), c.searchWorks);
router.get('/admin/works/:idWork/photos', verifyToken, allowRoles(CURATE), c.workPhotos);
router.get('/admin/projects', verifyToken, allowRoles(SHARE), c.listProjects);
router.post('/admin/projects', verifyToken, allowRoles(CURATE), c.createProject);
router.patch('/admin/projects/:id', verifyToken, allowRoles(CURATE), c.updateProject);
router.delete('/admin/projects/:id', verifyToken, allowRoles(CURATE), c.deleteProject);
router.get('/admin/links', verifyToken, allowRoles(SHARE), c.listLinks);
router.post('/admin/links', verifyToken, allowRoles(SHARE), c.createLink);
router.patch('/admin/links/:id', verifyToken, allowRoles(SHARE), c.updateLink);
router.delete('/admin/links/:id', verifyToken, allowRoles(SHARE), c.deleteLink);

module.exports = router;
