const express = require('express');
const router = express.Router();
const { allowRoles } = require('../middleware/byRol');
const {
  listClients,
  getClientDetail,
  updateClient,
  addContact,
  updateContact,
  deleteContact,
  splitContact,
  mergeClients,
  lookupClients,
} = require('../controllers/clientController');

// verifyToken se aplica globalmente en routes/index.js
// 👥 Clientes: fichas con contactos, obras, presupuestos, leads e invoices
const READ = ['owner', 'admin', 'recept', 'finance', 'finance-viewer'];
const WRITE = ['owner', 'admin', 'recept'];

router.get('/', allowRoles(READ), listClients);
router.get('/lookup', allowRoles(READ), lookupClients);
router.get('/:id', allowRoles(READ), getClientDetail);
router.patch('/:id', allowRoles(WRITE), updateClient);
router.post('/:id/contacts', allowRoles(WRITE), addContact);
router.post('/:id/merge', allowRoles(WRITE), mergeClients);
router.patch('/contacts/:contactId', allowRoles(WRITE), updateContact);
router.delete('/contacts/:contactId', allowRoles(WRITE), deleteContact);
router.post('/contacts/:contactId/split', allowRoles(WRITE), splitContact);

module.exports = router;
