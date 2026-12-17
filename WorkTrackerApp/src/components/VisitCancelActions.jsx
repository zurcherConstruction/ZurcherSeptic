/**
 * 🚫 Rechazo del mantenimiento (firma del cliente) y 🚪 "No había nadie"
 *
 * - Rechazo: el cliente escribe su nombre y firma con el dedo. El servidor arma el PDF,
 *   cancela esta visita y todas las pendientes de la obra.
 * - No había nadie: foto obligatoria del frente de la casa. Cancela solo esta visita.
 *
 * La firma se manda como trazos (puntos), no como imagen: no necesita librerías nativas.
 * En los dos casos se manda la ubicación del celular (si dio permiso) para saber si estaba en la casa.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Modal, ScrollView, Alert,
  ActivityIndicator, StyleSheet, PanResponder, Image, KeyboardAvoidingView, Platform,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_URL } from '../utils/axios';

const strokeToPath = (stroke) => {
  if (!stroke.length) return '';
  const [first, ...rest] = stroke;
  if (!rest.length) return `M${first.x} ${first.y} L${first.x + 0.5} ${first.y + 0.5}`;
  return `M${first.x} ${first.y} ` + rest.map(p => `L${p.x} ${p.y}`).join(' ');
};

// ── Recuadro de firma con el dedo ─────────────────────────────────────────
const SignaturePad = ({ strokes, setStrokes, size, setSize, onDrawingChange }) => {
  const current = useRef([]);
  const [, force] = useState(0);

  const point = (evt) => ({
    x: Math.round(evt.nativeEvent.locationX * 10) / 10,
    y: Math.round(evt.nativeEvent.locationY * 10) / 10,
  });

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        onDrawingChange?.(true);
        current.current = [point(evt)];
        force(n => n + 1);
      },
      onPanResponderMove: (evt) => {
        current.current.push(point(evt));
        force(n => n + 1);
      },
      onPanResponderRelease: () => {
        const done = current.current;
        current.current = [];
        if (done.length) setStrokes(prev => [...prev, done]);
        onDrawingChange?.(false);
      },
      onPanResponderTerminate: () => {
        current.current = [];
        onDrawingChange?.(false);
      },
    })
  ).current;

  return (
    <View
      style={styles.pad}
      onLayout={e => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      {...responder.panHandlers}
    >
      <Svg width={size.width} height={size.height} pointerEvents="none">
        {strokes.map((s, i) => (
          <Path key={i} d={strokeToPath(s)} stroke="#0f172a" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {current.current.length > 0 && (
          <Path d={strokeToPath(current.current)} stroke="#0f172a" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </Svg>
      {!strokes.length && !current.current.length && (
        <Text style={styles.padHint} pointerEvents="none">Firme aquí / Sign here</Text>
      )}
    </View>
  );
};

/** Ubicación del celular. Nunca bloquea: si no hay permiso o tarda, devuelve null. */
const getCurrentLocation = async () => {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const timeout = new Promise(resolve => setTimeout(() => resolve(null), 15000));
    const current = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null);
    const pos = (await Promise.race([current, timeout])) || (await Location.getLastKnownPositionAsync().catch(() => null));
    if (!pos?.coords) return null;
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    };
  } catch {
    return null;
  }
};

const errorMessage = (error, fallback) => {
  if (!error?.response) return 'Sin conexión. Esto necesita señal: probá de nuevo cuando tengas internet.';
  return error.response?.data?.message || fallback;
};

// ── Acciones ──────────────────────────────────────────────────────────────
const VisitCancelActions = ({ visitId, propertyAddress, onDone }) => {
  const [mode, setMode] = useState(null); // 'reject' | 'noAccess' | null
  const [sending, setSending] = useState(false);

  // Rechazo
  const [signerName, setSignerName] = useState('');
  const [reason, setReason] = useState('');
  const [strokes, setStrokes] = useState([]);
  const [padSize, setPadSize] = useState({ width: 0, height: 0 });
  const [drawing, setDrawing] = useState(false);

  // No había nadie
  const [photo, setPhoto] = useState(null);
  const [notes, setNotes] = useState('');

  // 📍 Ubicación: se pide al abrir cualquiera de las dos pantallas, así está lista al enviar
  const [location, setLocation] = useState(null);
  const [locating, setLocating] = useState(false);
  const locationPromise = useRef(null);
  useEffect(() => {
    if (!mode) return;
    let alive = true;
    setLocating(true);
    locationPromise.current = getCurrentLocation();
    locationPromise.current.then(loc => {
      if (!alive) return;
      setLocation(loc);
      setLocating(false);
    });
    return () => { alive = false; };
  }, [mode]);

  // Si todavía la está buscando al enviar, la espera (máx. ~15 s)
  const awaitLocation = async () => location || (locationPromise.current ? await locationPromise.current : null);

  const close = () => {
    if (sending) return;
    setMode(null);
    setSignerName(''); setReason(''); setStrokes([]);
    setPhoto(null); setNotes('');
    setLocation(null);
  };

  const authHeaders = async () => {
    const token = await AsyncStorage.getItem('token');
    return { Authorization: `Bearer ${token}` };
  };

  const submitRejection = async () => {
    if (!signerName.trim()) return Alert.alert('Falta el nombre', 'Escribí el nombre de quien firma.');
    const points = strokes.reduce((n, s) => n + s.length, 0);
    if (!strokes.length || points < 5) return Alert.alert('Falta la firma', 'El cliente tiene que firmar en el recuadro.');

    setSending(true);
    try {
      const loc = await awaitLocation();
      const res = await axios.post(
        `${API_URL}/maintenance/${visitId}/client-rejection`,
        {
          signerName: signerName.trim(),
          reason: reason.trim(),
          signature: { strokes, width: Math.round(padSize.width), height: Math.round(padSize.height) },
          ...(loc || {}),
        },
        { headers: await authHeaders(), timeout: 60000 }
      );
      setSending(false);
      setMode(null);
      Alert.alert('🚫 Mantenimiento rechazado', res.data?.message || 'Se canceló el mantenimiento.', [
        { text: 'OK', onPress: () => onDone?.() },
      ]);
    } catch (error) {
      setSending(false);
      Alert.alert('No se pudo registrar', errorMessage(error, 'Intentá de nuevo.'));
    }
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') return Alert.alert('Permiso', 'Se necesita la cámara para sacar la foto.');
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (result.canceled || !result.assets?.[0]) return;
    const small = await manipulateAsync(result.assets[0].uri, [{ resize: { width: 1600 } }], {
      compress: 0.7, format: SaveFormat.JPEG,
    });
    setPhoto(small.uri);
  };

  const submitNoAccess = async () => {
    if (!photo) return Alert.alert('Falta la foto', 'Sacá una foto del frente de la casa como prueba.');
    setSending(true);
    try {
      const form = new FormData();
      const fileName = `no_access_${Date.now()}.jpg`;
      if (Platform.OS === 'web') {
        // En el navegador FormData necesita el archivo real (Blob), no { uri, name, type }
        const blob = await (await fetch(photo)).blob();
        form.append('photo', blob, fileName);
      } else {
        form.append('photo', { uri: photo, name: fileName, type: 'image/jpeg' });
      }
      if (notes.trim()) form.append('notes', notes.trim());
      const loc = await awaitLocation();
      if (loc) {
        form.append('latitude', String(loc.latitude));
        form.append('longitude', String(loc.longitude));
        if (loc.accuracy != null) form.append('accuracy', String(loc.accuracy));
      }
      const res = await axios.post(`${API_URL}/maintenance/${visitId}/no-access`, form, {
        // En web el navegador arma el Content-Type con el boundary; en el celular se indica
        headers: { ...(await authHeaders()), ...(Platform.OS === 'web' ? {} : { 'Content-Type': 'multipart/form-data' }) },
        timeout: 120000,
      });
      setSending(false);
      setMode(null);
      Alert.alert('🚪 Visita cancelada', res.data?.message || 'Se registró que no había nadie.', [
        { text: 'OK', onPress: () => onDone?.() },
      ]);
    } catch (error) {
      setSending(false);
      Alert.alert('No se pudo registrar', errorMessage(error, 'Intentá de nuevo.'));
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>¿No se pudo hacer la visita?</Text>
      <View style={styles.row}>
        <TouchableOpacity style={[styles.actionBtn, styles.rejectBtn]} onPress={() => setMode('reject')}>
          <Text style={styles.actionText}>🚫 El cliente rechaza</Text>
          <Text style={styles.actionSub}>Firma y se cancelan todas</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionBtn, styles.noAccessBtn]} onPress={() => setMode('noAccess')}>
          <Text style={styles.actionText}>🚪 No había nadie</Text>
          <Text style={styles.actionSub}>Foto y se cancela esta</Text>
        </TouchableOpacity>
      </View>

      {/* ── Rechazo con firma ── */}
      <Modal visible={mode === 'reject'} animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.modal} contentContainerStyle={{ paddingBottom: 40 }} scrollEnabled={!drawing} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalTitle}>Maintenance Service Decline</Text>
            <Text style={styles.address}>📍 {propertyAddress || ''}</Text>
            <Text style={styles.locationStatus}>
              {locating ? '📍 Buscando ubicación…' : location ? '📍 Ubicación registrada' : '📍 Sin ubicación (activá el GPS / permiso)'}
            </Text>

            <View style={styles.statement}>
              <Text style={styles.statementText}>
                I, the undersigned, decline the maintenance service for the septic system at this property. This cancels
                today's visit and all remaining scheduled visits under the current maintenance agreement.
              </Text>
              <Text style={[styles.statementText, { marginTop: 8 }]}>
                I understand that Zurcher Septic will not perform further maintenance visits at this property, and that I am
                responsible for keeping the system maintained as required by the Florida Department of Health and the
                system manufacturer.
              </Text>
            </View>
            <Text style={styles.warning}>⚠️ Se cancelan esta visita y todas las pendientes de esta casa.</Text>

            <Text style={styles.label}>Client name / Nombre del cliente *</Text>
            <TextInput style={styles.input} value={signerName} onChangeText={setSignerName} placeholder="Full name" autoCapitalize="words" />

            <Text style={styles.label}>Reason (optional) / Motivo</Text>
            <TextInput style={[styles.input, { minHeight: 60 }]} value={reason} onChangeText={setReason} placeholder="Optional" multiline />

            <View style={styles.padHeader}>
              <Text style={styles.label}>Signature / Firma *</Text>
              {strokes.length > 0 && (
                <TouchableOpacity onPress={() => setStrokes([])}>
                  <Text style={styles.clear}>Borrar</Text>
                </TouchableOpacity>
              )}
            </View>
            <SignaturePad strokes={strokes} setStrokes={setStrokes} size={padSize} setSize={setPadSize} onDrawingChange={setDrawing} />

            <TouchableOpacity style={[styles.submit, styles.rejectBtn, sending && { opacity: 0.6 }]} onPress={submitRejection} disabled={sending}>
              {sending ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Firmar y cancelar mantenimiento</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancel} onPress={close} disabled={sending}>
              <Text style={styles.cancelText}>Volver</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── No había nadie ── */}
      <Modal visible={mode === 'noAccess'} animationType="slide" onRequestClose={close}>
        <ScrollView style={styles.modal} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>🚪 No había nadie</Text>
          <Text style={styles.address}>📍 {propertyAddress || ''}</Text>
          <Text style={styles.locationStatus}>
            {locating ? '📍 Buscando ubicación…' : location ? '📍 Ubicación registrada' : '📍 Sin ubicación (activá el GPS / permiso)'}
          </Text>
          <Text style={styles.help}>
            Sacá una foto del frente de la casa (o del aviso que dejaste en la puerta). La visita queda cancelada y le
            llega un aviso a la oficina.
          </Text>

          {photo ? (
            <TouchableOpacity onPress={takePhoto}>
              <Image source={{ uri: photo }} style={styles.photo} />
              <Text style={styles.retake}>Tocá para sacarla de nuevo</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.photoBtn} onPress={takePhoto}>
              <Text style={styles.photoBtnText}>📷 Sacar foto *</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.label}>Nota (opcional)</Text>
          <TextInput style={[styles.input, { minHeight: 60 }]} value={notes} onChangeText={setNotes} placeholder="Ej: portón cerrado, perros sueltos" multiline />

          <TouchableOpacity style={[styles.submit, styles.noAccessBtn, sending && { opacity: 0.6 }]} onPress={submitNoAccess} disabled={sending}>
            {sending ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Cancelar visita</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancel} onPress={close} disabled={sending}>
            <Text style={styles.cancelText}>Volver</Text>
          </TouchableOpacity>
        </ScrollView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#e5e7eb' },
  sectionTitle: { fontSize: 14, fontWeight: '600', color: '#6b7280', marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1, padding: 12, borderRadius: 8, alignItems: 'center' },
  rejectBtn: { backgroundColor: '#dc2626' },
  noAccessBtn: { backgroundColor: '#ea580c' },
  actionText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  actionSub: { color: '#fff', fontSize: 11, marginTop: 3, opacity: 0.9 },
  modal: { flex: 1, backgroundColor: '#fff', padding: 20, paddingTop: Platform.OS === 'ios' ? 60 : 30 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e3a8a', textAlign: 'center' },
  address: { fontSize: 14, color: '#374151', textAlign: 'center', marginTop: 6, marginBottom: 4 },
  locationStatus: { fontSize: 12, color: '#6b7280', textAlign: 'center', marginBottom: 14 },
  statement: { backgroundColor: '#f1f5f9', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#cbd5e1' },
  statementText: { fontSize: 14, color: '#1e293b', lineHeight: 20 },
  warning: { fontSize: 13, color: '#b91c1c', marginTop: 10, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 15, backgroundColor: '#fff' },
  padHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  clear: { color: '#2563eb', fontWeight: '600', marginBottom: 6 },
  pad: { height: 180, borderWidth: 2, borderColor: '#94a3b8', borderStyle: 'dashed', borderRadius: 8, backgroundColor: '#fafafa', overflow: 'hidden' },
  padHint: { position: 'absolute', alignSelf: 'center', top: 78, color: '#94a3b8', fontSize: 15 },
  submit: { marginTop: 20, padding: 15, borderRadius: 8, alignItems: 'center' },
  submitText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  cancel: { marginTop: 12, padding: 12, alignItems: 'center' },
  cancelText: { color: '#6b7280', fontSize: 15 },
  help: { fontSize: 14, color: '#4b5563', lineHeight: 20, marginBottom: 14 },
  photoBtn: { borderWidth: 2, borderColor: '#ea580c', borderStyle: 'dashed', borderRadius: 8, padding: 30, alignItems: 'center' },
  photoBtnText: { color: '#ea580c', fontWeight: 'bold', fontSize: 16 },
  photo: { width: '100%', height: 260, borderRadius: 8 },
  retake: { textAlign: 'center', color: '#6b7280', marginTop: 6, fontSize: 12 },
});

export default VisitCancelActions;
