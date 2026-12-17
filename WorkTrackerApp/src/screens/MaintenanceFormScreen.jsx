import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Switch,
  Image,
  Platform,
  Modal,
} from 'react-native';
import { Video } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import PdfViewer from '../utils/PdfViewer';
import VisitCancelActions from '../components/VisitCancelActions';
import axios from 'axios';
import { API_URL } from '../utils/axios';
import Toast from 'react-native-toast-message';

// 🆕 Importar sistema de autosave y offline
import { startAutosave, stopAutosave, forceSave } from '../utils/autosaveMobile';
import { getOfflineForm, clearOfflineData } from '../utils/offlineStorageMobile';
import { queueImageUpload, processQueue, getQueueStatus, isInQueue, removeQueueItems, waitForQueueIdle } from '../utils/imageUploadQueue';

// 🚀 SISTEMA DE UPLOADS INTELIGENTE
import UploadManager from '../utils/UploadManager';

// Componente CheckboxField SIN opción de adjuntar foto
const CheckboxFieldNoMedia = ({ label, value, notes, notesValue, onCheckChange, onNotesChange }) => {
  return (
    <View style={styles.checkboxContainer}>
      <View style={styles.checkboxHeader}>
        <Switch
          value={value}
          onValueChange={onCheckChange}
          trackColor={{ false: '#ccc', true: '#4CAF50' }}
          thumbColor={value ? '#fff' : '#f4f3f4'}
        />
        <Text style={styles.checkboxLabel}>{label}</Text>
      </View>
      
      {/* Siempre mostrar observaciones, sin importar el estado del toggle */}
      <View style={styles.checkboxDetails}>
        <Text style={styles.inputLabel}>Observaciones</Text>
        <TextInput
          style={styles.textArea}
          value={notesValue}
          onChangeText={onNotesChange}
          placeholder="Agregue observaciones..."
          multiline
          numberOfLines={2}
        />
      </View>
    </View>
  );
};

// Componente CheckboxField reutilizable
const CheckboxField = ({ label, value, notes, notesValue, onCheckChange, onNotesChange, onMediaAdd, onMediaRemove, mediaCount = 0, mediaFiles = [] }) => {
  return (
    <View style={styles.checkboxContainer}>
      <View style={styles.checkboxHeader}>
        <Switch
          value={value}
          onValueChange={onCheckChange}
          trackColor={{ false: '#ccc', true: '#4CAF50' }}
          thumbColor={value ? '#fff' : '#f4f3f4'}
        />
        <Text style={styles.checkboxLabel}>{label}</Text>
      </View>
      
      {/* Siempre mostrar observaciones y botón de foto, sin importar el estado del toggle */}
      <View style={styles.checkboxDetails}>
        <Text style={styles.inputLabel}>Observaciones</Text>
        <TextInput
          style={styles.textArea}
          value={notesValue}
          onChangeText={onNotesChange}
          placeholder="Agregue observaciones..."
          multiline
          numberOfLines={2}
        />
        
        <TouchableOpacity 
          style={styles.mediaButton}
          onPress={onMediaAdd}
        >
          <Text style={styles.mediaButtonText}>
            📷 Adjuntar Foto {mediaCount > 0 && `(${mediaCount})`}
          </Text>
        </TouchableOpacity>

        {/* Miniaturas de fotos */}
        {mediaFiles.length > 0 && (
          <View style={styles.thumbnailContainer}>
            <Text style={styles.thumbnailTitle}>Fotos adjuntas:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbnailScroll}>
              {mediaFiles.map((file, index) => (
                <View key={index} style={styles.thumbnailWrapper}>
                  <Image 
                    source={{ uri: file.uri }} 
                    style={styles.thumbnail}
                    resizeMode="cover"
                  />
                  <TouchableOpacity 
                    style={styles.thumbnailDeleteButton}
                    onPress={() => onMediaRemove && onMediaRemove(index)}
                  >
                    <Ionicons name="close-circle" size={24} color="#ff4444" />
                  </TouchableOpacity>
                  <Text style={styles.thumbnailIndex}>{index + 1}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  );
};

const MaintenanceFormScreen = ({ route, navigation }) => {
  const visit = route?.params?.visit;
  const isEditing = route?.params?.isEditing || false;
  const isCompletedVisit = visit?.status === 'completed';
  
  // 🚀 INICIALIZAR UPLOAD MANAGER
  const uploadManager = useRef(new UploadManager()).current;
  
  // 🔒 Guard contra doble-press en submit
  const isSubmittingRef = useRef(false);
  
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [visitData, setVisitData] = useState(null);
  const [permitData, setPermitData] = useState(null);
  const [uploadProgress, setUploadProgress] = useState({}); // Progreso de uploads
  
  // Form state - EXACTAMENTE igual que WorkerMaintenanceDetail.jsx
  const [formData, setFormData] = useState({
    // Fecha de inspección
    actualVisitDate: new Date().toISOString().split('T')[0],
    
    // Niveles (igual que frontend web)
    tank_inlet_level: '',
    tank_inlet_notes: '',
    tank_outlet_level: '',
    tank_outlet_notes: '',
    
    // Inspección General
    strong_odors: false,
    strong_odors_notes: '',
    water_level_ok: false,
    water_level_notes: '',
    visible_leaks: false,
    visible_leaks_notes: '',
    area_around_dry: false,
    area_around_notes: '',
    needs_pumping: false,
    needs_pumping_notes: '',
    
    // Sistema ATU
    blower_working: false,
    blower_working_notes: '',
    blower_filter_clean: false,
    blower_filter_notes: '',
    diffusers_bubbling: false,
    diffusers_bubbling_notes: '',
    clarified_water_outlet: false,
    clarified_water_notes: '',
    discharge_pump_ok: false,
    discharge_pump_notes: '',
    cap_green_inspected: false,
    cap_green_notes: '',
    
    // Lift Station - OPCIONALES
    has_lift_station: false, // Control de visibilidad
    alarm_working: false,
    alarm_working_notes: '',
    pump_running: false,
    pump_running_notes: '',
    float_switches: false,
    float_switches_notes: '',
    pump_condition: false, // Existe en formData del frontend
    pump_condition_notes: '',
    
    // PBTS - OPCIONALES
    has_pbts: false, // Control de visibilidad
    well_points_quantity: '',
    well_sample_1_url: '',
    well_sample_1_observations: '',
    well_sample_1_notes: '',
    well_sample_2_url: '',
    well_sample_2_observations: '',
    well_sample_2_notes: '',
    well_sample_3_url: '',
    well_sample_3_observations: '',
    well_sample_3_notes: '',
    
    // VIDEO
    system_video_url: '',
    
    // Generales
    general_notes: '',
  });
  const formDataRef = useRef(formData);
  useEffect(() => { formDataRef.current = formData; }, [formData]);


  // Media files storage (campo -> array de archivos) - igual que el frontend web
  const [files, setFiles] = useState({});
  const [generalMedia, setGeneralMedia] = useState([]);
  const [systemVideo, setSystemVideo] = useState(null);
  const [finalSystemImage, setFinalSystemImage] = useState(null); // 🆕 Imagen final del sistema
  const [wellSampleFiles, setWellSampleFiles] = useState({
    sample1: null,
    sample2: null,
    sample3: null
  });
  
  // Estados para el visor de PDF
  const [pdfViewerVisible, setPdfViewerVisible] = useState(false);
  const [selectedPdfUri, setSelectedPdfUri] = useState(null);

  // 🆕 Estados para autosave y offline
  const [queueStatus, setQueueStatus] = useState({ total: 0, pending: 0 });
  const autosaveCleanupRef = useRef(null);

  // 🚀 useEffect para inicializar upload manager y autosave
  useEffect(() => {
    if (!visit?.id) return;

    if (__DEV__) console.log('🚀 Autosave + upload monitor iniciado:', visit.id);

    // Inicializar monitoreo de red para uploads inteligentes
    uploadManager.initNetworkMonitoring();
    
    // Procesar uploads pendientes si hay conexión
    uploadManager.processPendingUploads();

    // Iniciar autosave cada 30 segundos
    const cleanup = startAutosave(
      visit.id,
      () => formDataRef.current, // Getter del formData ACTUAL (con () => formData quedaba el del momento de abrir)
      30000 // 30 segundos
    );

    autosaveCleanupRef.current = cleanup;

    // Cargar datos offline si existen
    loadOfflineData();

    // Actualizar estado de cola periódicamente
    const queueInterval = setInterval(async () => {
      const status = await getQueueStatus();
      setQueueStatus(status);
    }, 5000); // Cada 5 segundos

    // Intentar procesar cola al iniciar
    processQueue().catch(err => console.error('Queue error:', err));

    return () => {
      if (__DEV__) console.log('🛑 Deteniendo autosave');
      if (autosaveCleanupRef.current) {
        autosaveCleanupRef.current();
      }
      clearInterval(queueInterval);
    };
  }, [visit?.id]); // Solo reiniciar si cambia visitId

  // 🆕 Cargar datos offline si existen
  const loadOfflineData = async () => {
    if (!visit?.id) return;

    try {
      const offlineData = await getOfflineForm(visit.id);
      if (offlineData?.formData) {
        if (__DEV__) console.log('📦 Datos offline recuperados');
        setFormData(offlineData.formData);
        Toast.show({
          type: 'success',
          text1: '📦 Datos recuperados',
          text2: 'Se cargaron cambios guardados offline',
          position: 'bottom',
          visibilityTime: 3000
        });
      }
    } catch (error) {
      console.error('Error cargando datos offline:', error);
    }
  };

  // 🔧 Función para procesar datos de la visita (definida antes para ser usada en useEffect)
  const processVisitData = (visitObj) => {
      
      setVisitData(visitObj);
      

      
      if (visitObj.work?.permit || visitObj.work?.Permit) {
        const permit = visitObj.work.permit || visitObj.work.Permit;
        setPermitData(permit);
      }
      
      // Cargar imágenes existentes de mediaFiles organizadas por fieldName
      if (visitObj.mediaFiles && visitObj.mediaFiles.length > 0) {
        
        const imagesByField = {};
        visitObj.mediaFiles.forEach(media => {
          const fieldName = media.fieldName || 'general';
          if (!imagesByField[fieldName]) {
            imagesByField[fieldName] = [];
          }
          imagesByField[fieldName].push({
            uri: media.mediaUrl,
            name: media.originalName || 'image',
            isExisting: true,
            id: media.id,
            timestamp: Date.now() + Math.random() // Única por archivo
          });
        });
      
        setFiles({ ...imagesByField });
      }
      
      // Cargar imágenes de PBTS (well_sample URLs)
      if (visitObj.well_sample_1_url || visitObj.well_sample_2_url || visitObj.well_sample_3_url) {
        setWellSampleFiles({
          sample1: visitObj.well_sample_1_url ? { 
            uri: visitObj.well_sample_1_url, 
            isExisting: true,
            timestamp: Date.now()
          } : null,
          sample2: visitObj.well_sample_2_url ? { 
            uri: visitObj.well_sample_2_url, 
            isExisting: true,
            timestamp: Date.now()
          } : null,
          sample3: visitObj.well_sample_3_url ? { 
            uri: visitObj.well_sample_3_url, 
            isExisting: true,
            timestamp: Date.now()
          } : null,
        });
      }
      
      // Cargar video del sistema
      if (visitObj.system_video_url) {
        setSystemVideo({ 
          uri: visitObj.system_video_url, 
          isExisting: true,
          type: 'video/mp4',
          name: 'system_video.mp4',
          timestamp: Date.now()
        });
      }
      
      // 🆕 Cargar imagen final del sistema
      if (visitObj.final_system_image_url) {
        setFinalSystemImage({
          uri: visitObj.final_system_image_url,
          isExisting: true,
          type: 'image/jpeg',
          name: 'final_system_image.jpg',
          timestamp: Date.now()
        });
      }
      
      // Cargar datos existentes del formulario si la visita ya tiene datos
      if (visitObj.actualVisitDate || visitObj.tank_inlet_level) {
        setFormData({
          actualVisitDate: visitObj.actualVisitDate || new Date().toISOString().split('T')[0],
          tank_inlet_level: visitObj.tank_inlet_level ? String(visitObj.tank_inlet_level) : '',
          tank_inlet_notes: visitObj.tank_inlet_notes || '',
          tank_outlet_level: visitObj.tank_outlet_level ? String(visitObj.tank_outlet_level) : '',
          tank_outlet_notes: visitObj.tank_outlet_notes || '',
          strong_odors: visitObj.strong_odors ?? false, // ✅ Usar ?? para preservar false guardado
          strong_odors_notes: visitObj.strong_odors_notes || '',
          water_level_ok: visitObj.water_level_ok ?? false,
          water_level_notes: visitObj.water_level_notes || '',
          visible_leaks: visitObj.visible_leaks ?? false,
          visible_leaks_notes: visitObj.visible_leaks_notes || '',
          area_around_dry: visitObj.area_around_dry ?? false,
          area_around_notes: visitObj.area_around_notes || '',
          cap_green_inspected: visitObj.cap_green_inspected ?? false,
          cap_green_notes: visitObj.cap_green_notes || '',
          needs_pumping: visitObj.needs_pumping ?? false,
          needs_pumping_notes: visitObj.needs_pumping_notes || '',
          blower_working: visitObj.blower_working ?? false,
          blower_working_notes: visitObj.blower_working_notes || '',
          blower_filter_clean: visitObj.blower_filter_clean ?? false,
          blower_filter_notes: visitObj.blower_filter_notes || '',
          diffusers_bubbling: visitObj.diffusers_bubbling ?? false,
          diffusers_bubbling_notes: visitObj.diffusers_bubbling_notes || '',
          clarified_water_outlet: visitObj.clarified_water_outlet ?? false,
          clarified_water_notes: visitObj.clarified_water_notes || '',
          discharge_pump_ok: visitObj.discharge_pump_ok ?? false,
          discharge_pump_notes: visitObj.discharge_pump_notes || '',
          has_lift_station: visitObj.has_lift_station ?? false, // Usar ?? para preservar false
          alarm_working: visitObj.alarm_working ?? false,
          alarm_working_notes: visitObj.alarm_working_notes || '',
          pump_running: visitObj.pump_running ?? false,
          pump_running_notes: visitObj.pump_running_notes || '',
          float_switches: visitObj.float_switches ?? false,
          float_switches_notes: visitObj.float_switches_notes || '',
          pump_condition: visitObj.pump_condition ?? false,
          pump_condition_notes: visitObj.pump_condition_notes || '',
          has_pbts: visitObj.has_pbts ?? false, // Usar ?? para preservar false
          well_points_quantity: visitObj.well_points_quantity ? String(visitObj.well_points_quantity) : '', // Convertir a string
          well_sample_1_observations: visitObj.well_sample_1_observations || '',
          well_sample_1_notes: visitObj.well_sample_1_notes || '',
          well_sample_2_observations: visitObj.well_sample_2_observations || '',
          well_sample_2_notes: visitObj.well_sample_2_notes || '',
          well_sample_3_observations: visitObj.well_sample_3_observations || '',
          well_sample_3_notes: visitObj.well_sample_3_notes || '',
          general_notes: visitObj.general_notes || '',
        });
      }
      
      setLoading(false);
  };

  // 🆕 Cargar detalles completos de la visita (con mediaFiles)
  useEffect(() => {
    const fetchVisitDetails = async () => {
      if (!visit?.id) return;
      
      try {
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        
        const response = await axios.get(
          `${API_URL}/maintenance/${visit.id}/details`,
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );
        
        if (response.data.visit) {
          processVisitData(response.data.visit);
        }
      } catch (error) {
        console.error('❌ Error cargando visita:', error.message);
        if (visit) {
          processVisitData(visit);
        }
      }
    };
    
    fetchVisitDetails();
    requestMediaPermissions();
  }, [visit?.id]);

  const requestMediaPermissions = async () => {
    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    const { status: mediaStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (cameraStatus !== 'granted' || mediaStatus !== 'granted') {
      Alert.alert('Permisos necesarios', 'Se necesitan permisos de cámara y galería para subir fotos.');
    }
  };

  const handleOpenPdf = async (pdfSource) => {
    // 🌐 En la versión web no hay sistema de archivos del celular: se abre en otra pestaña
    if (Platform.OS === 'web') {
      try {
        if (typeof pdfSource === 'string' && /^https?:\/\//.test(pdfSource)) {
          window.open(pdfSource, '_blank', 'noopener');
          return;
        }
        let bytes;
        if (pdfSource?.type === 'Buffer' && Array.isArray(pdfSource.data)) {
          bytes = new Uint8Array(pdfSource.data);
        } else if (typeof pdfSource === 'string') {
          const b64 = pdfSource.startsWith('data:') ? pdfSource.split(',')[1] : pdfSource;
          bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        } else {
          throw new Error('Formato de PDF no reconocido');
        }
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        window.open(url, '_blank', 'noopener');
      } catch (error) {
        Alert.alert('Error al abrir PDF', error.message);
      }
      return;
    }
    try {
      let fileUri;

      // Verificar si es un objeto Buffer de Sequelize
      if (pdfSource?.type === 'Buffer' && Array.isArray(pdfSource.data)) {
        // Convertir array de bytes a base64
        const uint8Array = new Uint8Array(pdfSource.data);
        let binary = '';
        const chunkSize = 8192; // Procesar en chunks para evitar stack overflow
        
        for (let i = 0; i < uint8Array.length; i += chunkSize) {
          const chunk = uint8Array.slice(i, i + chunkSize);
          binary += String.fromCharCode.apply(null, chunk);
        }
        
        const base64String = btoa(binary);
        
        const tempFileName = `permit_${Date.now()}.pdf`;
        fileUri = `${FileSystem.cacheDirectory}${tempFileName}`;
        
        await FileSystem.writeAsStringAsync(fileUri, base64String, {
          encoding: 'base64', // Usar string en lugar de EncodingType
        });
      } else if (typeof pdfSource === 'string' && (pdfSource.startsWith('http://') || pdfSource.startsWith('https://'))) {
        // Es una URL
        const tempFileName = `permit_${Date.now()}.pdf`;
        fileUri = `${FileSystem.cacheDirectory}${tempFileName}`;
        
        const downloadResult = await FileSystem.downloadAsync(pdfSource, fileUri);
        
        if (downloadResult.status !== 200) {
          throw new Error(`Error al descargar PDF (status ${downloadResult.status})`);
        }
        fileUri = downloadResult.uri;
      } else if (typeof pdfSource === 'string') {
        // String base64
        let base64Pdf = pdfSource;
        
        // Remover prefijo si existe
        if (pdfSource.startsWith("data:application/pdf;base64,")) {
          base64Pdf = pdfSource.split(",")[1];
        }
        
        const tempFileName = `permit_${Date.now()}.pdf`;
        fileUri = `${FileSystem.cacheDirectory}${tempFileName}`;
        await FileSystem.writeAsStringAsync(fileUri, base64Pdf, {
          encoding: 'base64',
        });
      } else {
        throw new Error("Formato de PDF no reconocido");
      }

      // Abrir en el visor de PDF
      setSelectedPdfUri(fileUri);
      setPdfViewerVisible(true);

    } catch (error) {
      Alert.alert("Error al abrir PDF", error.message);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleFileChange = (fieldName, newFiles) => {
    setFiles(prev => ({ ...prev, [fieldName]: newFiles }));
  };

  const handleMediaAdd = async (fieldName) => {
    try {
      // 🆕 Preguntar si quiere cámara o galería (igual que PBTS)
      Alert.alert(
        'Agregar foto',
        '¿Cómo deseas agregar la foto?',
        [
          {
            text: 'Cámara',
            onPress: async () => {
              const result = await ImagePicker.launchCameraAsync({
                quality: 0.3,
                allowsEditing: true,
                aspect: [4, 3],
              });
              await processMediaImage(result, fieldName);
            }
          },
          {
            text: 'Galería',
            onPress: async () => {
              const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsMultipleSelection: false,
                quality: 0.3,
                allowsEditing: true,
                aspect: [4, 3],
              });
              await processMediaImage(result, fieldName);
            }
          },
          {
            text: 'Cancelar',
            style: 'cancel'
          }
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'No se pudo agregar la foto');
    }
  };

  const processMediaImage = async (result, fieldName) => {
    try {
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const imageUri = result.assets[0].uri;
        
        // 🆕 Agregar a cola de subida (comprime automáticamente)
        const queued = await queueImageUpload(visit.id, imageUri, fieldName);
        
        if (queued.success) {
          // Guardar referencia local para preview
          const queueItemId = queued.queueItem?.id; // 🆕 ID de cola para matching
          const fileObject = {
            uri: queued.uri, // URI de imagen comprimida
            name: `${fieldName}_${Date.now()}.jpg`,
            type: 'image/jpeg',
            queued: true, // Marcar como en cola
            queueId: queueItemId, // 🆕 Para encontrar URL de Cloudinary después
            timestamp: Date.now()
          };

          setFiles(prev => ({
            ...prev,
            [fieldName]: [...(prev[fieldName] || []), fileObject]
          }));

          // 🚫 TOAST ELIMINADO: Causaba problemas de UI fijo
          // La foto se agrega visualmente a la lista, no necesita toast adicional

          // 🆕 Procesar cola inmediatamente después de agregar
          processQueue().then(async (queueResult) => {
            // Actualizar estado después de procesar
            const status = await getQueueStatus();
            setQueueStatus(status);
            
            // 🆕 Obtener URL de Cloudinary del resultado
            const uploadResult = queueResult?.uploadedResults?.find(
              r => r.queueId === queueItemId && r.fieldName === fieldName
            );
            const cloudinaryUrl = uploadResult?.mediaUrl;
            const mediaId = uploadResult?.mediaId;

            // ⚠️ Marcar como subida SOLO si de verdad se subió. Antes se marcaba siempre, aunque
            // la subida fallara, y al completar la visita la foto NO se mandaba ("ya está en el servidor").
            const stillQueued = await isInQueue(queueItemId);
            if (!uploadResult && stillQueued) {
              return; // sigue pendiente → se manda con el formulario al completar
            }
            
            // Marcar imagen como subida y actualizar URI a Cloudinary
            setFiles(prev => ({
              ...prev,
              [fieldName]: (prev[fieldName] || []).map(f => 
                f.timestamp === fileObject.timestamp 
                  ? { 
                      ...f, 
                      isExisting: true, 
                      queued: false,
                      uri: cloudinaryUrl || f.uri, // 🔗 Usar URL de Cloudinary
                      id: mediaId || f.id // 🔗 ID de MaintenanceMedia
                    }
                  : f
              )
            }));
          }).catch(err => console.error('Error procesando cola:', err));
        }
      }
    } catch (error) {
      console.error('Error procesando imagen:', error);
      Alert.alert('Error', 'No se pudo agregar la foto');
    }
  };

  // Función para eliminar una foto de un campo específico
  const handleMediaRemove = async (fieldName, index) => {
    const fieldFiles = files[fieldName] || [];
    const fileToDelete = fieldFiles[index];
    
    Alert.alert(
      'Confirmar eliminación',
      '¿Estás seguro de que deseas eliminar esta foto?',
      [
        {
          text: 'Cancelar',
          style: 'cancel'
        },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              // Si la foto ya está guardada en el backend, eliminarla también del servidor
              if (fileToDelete.isExisting && fileToDelete.id) {
                const token = await AsyncStorage.getItem('token');
                
                const response = await axios.delete(`${API_URL}/maintenance/media/${fileToDelete.id}`, {
                  headers: { Authorization: `Bearer ${token}` }
                });
              }
              
              // Eliminar del estado local
              setFiles(prev => {
                const newFiles = fieldFiles.filter((_, i) => i !== index);
                return {
                  ...prev,
                  [fieldName]: newFiles
                };
              });
              
              Alert.alert('Éxito', 'Foto eliminada correctamente');
            } catch (error) {
              Alert.alert('Error', 'No se pudo eliminar la foto del servidor');
            }
          }
        }
      ]
    );
  };

  // Función para eliminar una foto de muestra PBTS
  const handleWellSampleRemove = async (sampleNumber) => {
    const sampleFile = wellSampleFiles[`sample${sampleNumber}`];
    
    Alert.alert(
      'Confirmar eliminación',
      '¿Estás seguro de que deseas eliminar esta foto de muestra?',
      [
        {
          text: 'Cancelar',
          style: 'cancel'
        },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              // Si la foto ya está guardada en el backend, actualizar el campo a NULL
              if (sampleFile?.isExisting && visit?.id) {
                const token = await AsyncStorage.getItem('token');
                
                // Actualizar el campo well_sample_X_url a vacío
                const formDataToSend = new FormData();
                formDataToSend.append(`well_sample_${sampleNumber}_url`, '');
                
                const response = await axios.put(`${API_URL}/maintenance/${visit.id}`, formDataToSend, {
                  headers: { 
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data'
                  }
                });
              }
              
              // Eliminar del estado local
              setWellSampleFiles(prev => ({
                ...prev,
                [`sample${sampleNumber}`]: null
              }));
              
              Alert.alert('Éxito', 'Foto de muestra eliminada correctamente');
            } catch (error) {
              Alert.alert('Error', 'No se pudo eliminar la foto del servidor');
            }
          }
        }
      ]
    );
  };

  const handleWellSampleFile = async (sampleNumber) => {
    try {
      // Preguntar si quiere cámara o galería
      Alert.alert(
        'Seleccionar foto',
        '¿Cómo deseas agregar la foto?',
        [
          {
            text: 'Cámara',
            onPress: async () => {
              const result = await ImagePicker.launchCameraAsync({
                quality: 0.3,
                allowsEditing: true,
                aspect: [4, 3],
              });
              await processWellSampleImage(result, sampleNumber);
            }
          },
          {
            text: 'Galería',
            onPress: async () => {
              const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.3,
                allowsEditing: true,
                aspect: [4, 3],
              });
              await processWellSampleImage(result, sampleNumber);
            }
          },
          {
            text: 'Cancelar',
            style: 'cancel'
          }
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'No se pudo agregar la foto');
    }
  };

  const processWellSampleImage = async (result, sampleNumber) => {
    try {
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const imageUri = result.assets[0].uri;
        
        const optimizedImage = await manipulateAsync(
          imageUri,
          [{ resize: { width: 600 } }],
          { compress: 0.3, format: SaveFormat.JPEG }
        );

        const filename = optimizedImage.uri.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : 'image/jpeg';

        const fileObject = {
          uri: optimizedImage.uri,
          name: filename,
          type: type,
        };

        // Guardar archivo igual que el frontend web - archivos separados
        setWellSampleFiles(prev => ({
          ...prev,
          [`sample${sampleNumber}`]: fileObject
        }));

        Alert.alert('Éxito', `Foto de Muestra ${sampleNumber} agregada`);
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo tomar la foto');
    }
  };

  const handleSystemVideo = async () => {
    try {
      // Preguntar si quiere cámara o galería
      Alert.alert(
        'Seleccionar video',
        '¿Cómo deseas agregar el video?',
        [
          {
            text: 'Grabar video',
            onPress: async () => {
              const result = await ImagePicker.launchCameraAsync({
                mediaTypes: ['videos'],
                videoMaxDuration: 30,
                quality: 0.3,
              });
              await processSystemVideo(result);
            }
          },
          {
            text: 'Galería',
            onPress: async () => {
              const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['videos'],
                videoMaxDuration: 30,
                quality: 0.3,
              });
              await processSystemVideo(result);
            }
          },
          {
            text: 'Cancelar',
            style: 'cancel'
          }
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'No se pudo agregar el video');
    }
  };

  const processSystemVideo = async (result) => {
    try {
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const videoUri = result.assets[0].uri;
        const filename = videoUri.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `video/${match[1]}` : 'video/mp4';

        const videoObject = {
          uri: videoUri,
          name: filename,
          type: type,
          isExisting: false
        };

        setSystemVideo(videoObject);
        Alert.alert('✅ Video Agregado', 'Video del sistema agregado correctamente');
      }
    } catch (error) {
      console.error('❌ Error procesando video:', error);
      Alert.alert('Error', 'No se pudo procesar el video');
    }
  };
  
  // 🆕 Handler para imagen final del sistema
  const handleFinalSystemImage = async () => {
    try {
      Alert.alert(
        'Imagen Final del Sistema',
        '¿Cómo deseas agregar la imagen?',
        [
          {
            text: 'Tomar foto',
            onPress: async () => {
              const result = await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                quality: 0.3,
                allowsEditing: true,
                aspect: [4, 3],
              });
              await processFinalSystemImage(result);
            }
          },
          {
            text: 'Galería',
            onPress: async () => {
              const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.3,
                allowsEditing: true,
                aspect: [4, 3],
              });
              await processFinalSystemImage(result);
            }
          },
          {
            text: 'Cancelar',
            style: 'cancel'
          }
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'No se pudo agregar la imagen');
    }
  };

  const processFinalSystemImage = async (result) => {
    try {
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const imageUri = result.assets[0].uri;
        const filename = imageUri.split('/').pop();
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : 'image/jpeg';

        const imageObject = {
          uri: imageUri,
          name: filename,
          type: type,
          isExisting: false
        };

        setFinalSystemImage(imageObject);
        Alert.alert('✅ Imagen Agregada', 'Imagen final del sistema agregada correctamente');
      }
    } catch (error) {
      console.error('❌ Error procesando imagen:', error);
      Alert.alert('Error', 'No se pudo procesar la imagen');
    }
  };

  const handleSubmit = async (markAsCompleted = false) => {
    // 🔒 Guard sincrónico contra doble-press
    if (isSubmittingRef.current) {
      if (__DEV__) console.log('⚠️ Submit ya en progreso, ignorando doble-press');
      return;
    }
    isSubmittingRef.current = true;
    
    try {

      
      if (!visit?.id) {
        Alert.alert('Error', 'ID de visita no válido');
        if (__DEV__) console.error('❌ Visit ID no válido');
        isSubmittingRef.current = false;
        return;
      }

      // Validaciones - solo para marcar como completado
      if (markAsCompleted) {
        // 1. Fecha requerida
        if (!formData.actualVisitDate) {
          Alert.alert('Formulario incompleto', 'La fecha de inspección es requerida para completar');
          return;
        }

        // 2. Video del sistema obligatorio
        if (!systemVideo || !systemVideo.uri) {
          Alert.alert(
            'Video Requerido', 
            'Debe agregar el video del sistema para completar la visita'
          );
          return;
        }

        // 3. Niveles del tanque requeridos (valores y fotos)
        if (!formData.tank_inlet_level || !formData.tank_outlet_level) {
          Alert.alert(
            'Niveles Requeridos',
            'Debe ingresar los niveles del tanque (entrada y salida) para completar'
          );
          return;
        }

        // 4. Fotos de niveles de tanque requeridas
        if (!files.tank_inlet_level || files.tank_inlet_level.length === 0) {
          Alert.alert(
            'Foto Requerida',
            'Debe agregar al menos una foto del nivel de entrada del tanque'
          );
          return;
        }

        if (!files.tank_outlet_level || files.tank_outlet_level.length === 0) {
          Alert.alert(
            'Foto Requerida',
            'Debe agregar al menos una foto del nivel de salida del tanque'
          );
          return;
        }

        // 5. Foto de nivel de agua correcto requerida
        if (!files.cap_green_inspected || files.cap_green_inspected.length === 0) {
          Alert.alert(
            'Foto Requerida',
            'Debe agregar al menos una foto de la tapa verde / nivel de agua correcto'
          );
          return;
        }

        // 6. Fotos de blower requeridas si el sistema tiene ATU
        if (formData.has_atu === 'SI' || formData.has_atu === true) {
          if (!files.blower_working || files.blower_working.length === 0) {
            Alert.alert(
              'Foto Requerida',
              'Debe agregar al menos una foto del blower funcionando'
            );
            return;
          }

          if (!files.blower_filter_clean || files.blower_filter_clean.length === 0) {
            Alert.alert(
              'Foto Requerida',
              'Debe agregar al menos una foto del filtro del blower'
            );
            return;
          }
        }

        // 7. Foto de panel de alarma requerida si tiene lift station
        if (formData.has_lift_station === 'SI' || formData.has_lift_station === true) {
          if (!files.alarm_working || files.alarm_working.length === 0) {
            Alert.alert(
              'Foto Requerida',
              'Debe agregar al menos una foto del panel de alarma funcionando'
            );
            return;
          }
        }

      }

      setSubmitting(true);

      // 📸 Fotos que pasaron por la cola de subida:
      //  - si ya no están en la cola → se subieron → no mandarlas de nuevo
      //  - si siguen en la cola → NO se subieron → sacarlas de la cola y mandarlas con el formulario
      await waitForQueueIdle();
      const filesToSend = {};
      const queueIdsToSend = [];
      for (const fieldName of Object.keys(files)) {
        const list = [];
        for (const f of (files[fieldName] || [])) {
          if (f && !f.isExisting && f.queueId) {
            if (await isInQueue(f.queueId)) {
              queueIdsToSend.push(f.queueId);
              list.push(f);
            } else {
              list.push({ ...f, isExisting: true, queued: false });
            }
          } else {
            list.push(f);
          }
        }
        filesToSend[fieldName] = list;
      }
      await removeQueueItems(queueIdsToSend);

      const token = await AsyncStorage.getItem('token');
      
      // Usar la misma lógica que axios.js para determinar el API_URL
      
      const formDataToSend = new FormData();
      
      // Indicar si se debe marcar como completado
      formDataToSend.append('markAsCompleted', markAsCompleted.toString());
      
      // Agregar campos del formulario - EXACTAMENTE igual que el frontend web
      Object.keys(formData).forEach(key => {
        if (typeof formData[key] === 'boolean') {
          formDataToSend.append(key, formData[key].toString());
        } else if (formData[key]) {
          formDataToSend.append(key, formData[key]);
        }
      });
      
     
      // Crear mapeo de archivos a campos - igual que el frontend web
      const fileFieldMapping = {};
      
      // Agregar archivos asociados a campos específicos
      Object.keys(filesToSend).forEach(fieldName => {
        const fieldFiles = filesToSend[fieldName];
        if (fieldFiles && fieldFiles.length > 0) {
          fieldFiles.forEach((file, index) => {
            // NO volver a subir archivos que ya existen en Cloudinary (isExisting: true)
            if (file.isExisting) {
              return; // Skip archivos ya guardados
            }
            
            // Solo subir archivos nuevos
            const fileToAppend = {
              uri: file.uri,
              type: file.type || 'image/jpeg',
              name: file.name || `photo_${fieldName}_${index}.jpg`,
            };
            formDataToSend.append('maintenanceFiles', fileToAppend);
            fileFieldMapping[fileToAppend.name] = fieldName;
          });
        }
      });

      // Agregar archivos generales
      if (generalMedia && generalMedia.length > 0) {
        generalMedia.forEach((file, index) => {
          const fileToAppend = {
            uri: file.uri,
            type: file.type || 'image/jpeg',
            name: file.name || `photo_general_${index}.jpg`,
          };
          formDataToSend.append('maintenanceFiles', fileToAppend);
          fileFieldMapping[fileToAppend.name] = 'general';
        });
      }

      // Agregar imágenes de muestras PBTS/ATU - igual que el frontend web
      if (wellSampleFiles.sample1) {
        if (!wellSampleFiles.sample1.isExisting) {
          const sample1File = {
            uri: wellSampleFiles.sample1.uri,
            type: wellSampleFiles.sample1.type || 'image/jpeg',
            name: wellSampleFiles.sample1.name || 'wellSample1.jpg',
          };
          formDataToSend.append('wellSample1', sample1File);
        } else {
          // ✅ Preservar URL si ya existe
          formDataToSend.append('well_sample_1_url', wellSampleFiles.sample1.uri);
        }
      }
      if (wellSampleFiles.sample2) {
        if (!wellSampleFiles.sample2.isExisting) {
          const sample2File = {
            uri: wellSampleFiles.sample2.uri,
            type: wellSampleFiles.sample2.type || 'image/jpeg',
            name: wellSampleFiles.sample2.name || 'wellSample2.jpg',
          };
          formDataToSend.append('wellSample2', sample2File);
        } else {
          // ✅ Preservar URL si ya existe
          formDataToSend.append('well_sample_2_url', wellSampleFiles.sample2.uri);
        }
      }
      if (wellSampleFiles.sample3) {
        if (!wellSampleFiles.sample3.isExisting) {
          const sample3File = {
            uri: wellSampleFiles.sample3.uri,
            type: wellSampleFiles.sample3.type || 'image/jpeg',
            name: wellSampleFiles.sample3.name || 'wellSample3.jpg',
          };
          formDataToSend.append('wellSample3', sample3File);
        } else {
          // ✅ Preservar URL si ya existe
          formDataToSend.append('well_sample_3_url', wellSampleFiles.sample3.uri);
        }
      }

      // Agregar video del sistema
      if (systemVideo && !systemVideo.isExisting) {
        const videoFile = {
          uri: systemVideo.uri,
          type: systemVideo.type || 'video/mp4',
          name: systemVideo.name || 'systemVideo.mp4',
        };
        formDataToSend.append('systemVideo', videoFile);
      } else if (systemVideo && systemVideo.isExisting) {
        // ✅ Si el video ya existe, enviar el URL para preservarlo
        formDataToSend.append('system_video_url', systemVideo.uri);
      } else {
        // No hay video
      }
      
      // 🆕 Agregar imagen final del sistema (OBLIGATORIA)
      if (finalSystemImage && !finalSystemImage.isExisting) {
        const imageFile = {
          uri: finalSystemImage.uri,
          type: finalSystemImage.type || 'image/jpeg',
          name: finalSystemImage.name || 'finalSystemImage.jpg',
        };
        formDataToSend.append('finalSystemImage', imageFile);
      } else if (finalSystemImage && finalSystemImage.isExisting) {
        // ✅ Si la imagen ya existe, enviar el URL para preservarla
        formDataToSend.append('final_system_image_url', finalSystemImage.uri);
      } else if (!finalSystemImage && markAsCompleted) {
        Alert.alert(
          'Campo Obligatorio',
          '⚠️ La imagen final del sistema es obligatoria para completar el mantenimiento',
          [{ text: 'OK' }]
        );
        setSubmitting(false);
        return;
      }

      // Agregar mapeo de archivos
      formDataToSend.append('fileFieldMapping', JSON.stringify(fileFieldMapping));

      // 🔍 Detectar si hay archivos nuevos que subir
      const hasNewFiles = !!(Object.keys(fileFieldMapping).length > 0 || 
        (systemVideo && !systemVideo.isExisting) ||
        (finalSystemImage && !finalSystemImage.isExisting) ||
        (wellSampleFiles.sample1 && !wellSampleFiles.sample1.isExisting) ||
        (wellSampleFiles.sample2 && !wellSampleFiles.sample2.isExisting) ||
        (wellSampleFiles.sample3 && !wellSampleFiles.sample3.isExisting));

      // ⚡ Si NO hay archivos nuevos, usar JSON directo (más rápido y confiable)
      if (!hasNewFiles) {

        // Construir body JSON con todos los campos del formulario
        const jsonBody = { ...formData, markAsCompleted: markAsCompleted.toString() };
        
        // Agregar URLs preservadas
        if (systemVideo?.isExisting) jsonBody.system_video_url = systemVideo.uri;
        if (finalSystemImage?.isExisting) jsonBody.final_system_image_url = finalSystemImage.uri;
        if (wellSampleFiles.sample1?.isExisting) jsonBody.well_sample_1_url = wellSampleFiles.sample1.uri;
        if (wellSampleFiles.sample2?.isExisting) jsonBody.well_sample_2_url = wellSampleFiles.sample2.uri;
        if (wellSampleFiles.sample3?.isExisting) jsonBody.well_sample_3_url = wellSampleFiles.sample3.uri;
        jsonBody.fileFieldMapping = JSON.stringify(fileFieldMapping);

        try {
          const response = await axios.post(
            `${API_URL}/maintenance/${visit.id}/complete`,
            jsonBody,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              timeout: 30000, // 30s para JSON es suficiente
            }
          );

          if (response.data.visit) {
            setVisitData(response.data.visit);
          }

          setSubmitting(false);

          if (markAsCompleted) {
            clearOfflineData(`maintenance_${visit.id}`);
          }

          Alert.alert(
            '✅ Éxito',
            markAsCompleted 
              ? 'Mantenimiento actualizado exitosamente'
              : 'Progreso guardado exitosamente',
            [{ text: 'OK', onPress: () => navigation.goBack() }]
          );
          return;
        } catch (error) {
          console.error('❌ Error enviando JSON:', error.message);
          setSubmitting(false);
          
          let errorMessage = 'Error enviando formulario';
          if (error.response?.status === 401) {
            errorMessage = 'Sesión expirada, por favor inicie sesión nuevamente';
          } else if (!error.response) {
            errorMessage = 'Error de conexión. Intenta de nuevo.';
          } else {
            errorMessage = error.response?.data?.message || error.message;
          }
          Alert.alert('Error', errorMessage);
          return;
        }
      }

      // 📤 ENVIAR CON UPLOAD MANAGER (solo cuando hay archivos nuevos)
      const fileKey = UploadManager.generateFileKey(
        `/maintenance/${visit.id}`, 
        { markAsCompleted, timestamp: Date.now() }
      );

      const uploadConfig = {
        url: `${API_URL}/maintenance/${visit.id}/complete`,
        formData: formDataToSend,
        headers: {
          Authorization: `Bearer ${token}`,
          // ⚠️ NO establecer Content-Type: multipart/form-data manualmente
          // React Native auto-genera el boundary necesario para multipart
        },
        fileKey,
        onProgress: (progress) => {
          setUploadProgress(prev => ({ ...prev, [fileKey]: progress }));
        },
        onError: (error) => {
          console.error('❌ Error en upload:', error);
          setSubmitting(false);
          
          // Solo llegan acá los rechazos del servidor (4xx); los fallos de conexión se guardan solos
          let errorMessage = error.response?.data?.message || 'Error enviando formulario';
          if (error.response?.status === 401) {
            errorMessage = 'Sesión expirada, por favor inicie sesión nuevamente';
          }
          
          Alert.alert('Error', errorMessage);
        },
        onSuccess: (responseData) => {
          
          // Actualizar estado con respuesta del servidor
          if (responseData.visit) {
            setVisitData(responseData.visit);
          }
          
          setSubmitting(false);
          setUploadProgress(prev => ({ ...prev, [fileKey]: 100 }));
          
          // Limpiar datos offline si el envío fue exitoso
          if (markAsCompleted) {
            clearOfflineData(`maintenance_${visit.id}`);
          }
          
          Alert.alert(
            '✅ Éxito',
            markAsCompleted 
              ? 'Mantenimiento completado y enviado exitosamente'
              : 'Progreso guardado exitosamente',
            [
              {
                text: 'OK',
                onPress: () => navigation.goBack()
              }
            ]
          );
        }
      };

      // Usar el upload manager para envío inteligente
      const result = await uploadManager.uploadWithRetry(uploadConfig);
      
      if (result.success) {
        // Upload exitoso
      } else if (result.reason === 'saved_for_later') {
        setSubmitting(false);
        Alert.alert(
          '📡 Se guardó en el celular',
          'No se pudo enviar ahora (señal débil o falla del servidor). La visita y TODAS sus fotos quedaron guardadas ' +
          'en el celular y se envían solas cuando haya conexión. No borres la app ni cierres sesión hasta que se envíe.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      } else if (result.reason === 'no_connection') {
        Alert.alert(
          '📡 Sin Conexión',
          'El formulario se guardó y se enviará automáticamente cuando haya conexión',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      } else if (result.reason === 'upload_in_progress') {
        Alert.alert('⏳ En Progreso', 'Este formulario ya se está enviando');
      } else if (result.reason === 'already_uploaded') {
        Alert.alert('✅ Ya Enviado', 'Este formulario ya fue enviado anteriormente');
        navigation.goBack();
      } else {
        // Error definitivo después de todos los reintentos
        console.error(`❌ Upload fallido después de ${result.attempts} intentos:`, result.error);
      }

    } catch (error) {
      console.error('❌ Error en handleSubmit:', error);
      Alert.alert('Error', 'Error al enviar el formulario: ' + (error.response?.data?.message || error.message));
    } finally {
      setSubmitting(false);
      isSubmittingRef.current = false;
    }
  };

  // 🆕 Función para generar imagen de reporte
  const generateReport = async () => {
    try {
      setSubmitting(true);
      Alert.alert('Generando Reporte', 'Por favor espere...');
      // TODO: Implementar lógica de generación de reporte
      Alert.alert('Éxito', 'Reporte generado');
    } catch (error) {
      Alert.alert('Error', 'No se pudo generar el reporte');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1976d2" />
        <Text style={styles.loadingText}>Cargando datos de mantenimiento...</Text>
      </View>
    );
  }

  if (!visitData) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No se pudo cargar la información de la visita</Text>
      </View>
    );
  }

  const systemType = permitData?.systemType || '';
  const showATU = systemType.includes('ATU');
  // PBTS y Lift Station ahora SIEMPRE se muestran, el usuario decide con Switch si aplica
  const showPBTS = true;
  const showLiftStation = true;

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Formulario de Mantenimiento</Text>
        
        {/*  PROGRESO DE UPLOADS */}
        {Object.keys(uploadProgress).length > 0 && (
          <View style={styles.uploadProgressContainer}>
            {Object.entries(uploadProgress).map(([key, progress]) => (
              <View key={key} style={styles.progressBar}>
                <Text style={styles.progressText}>
                  📤 Enviando: {progress.toFixed(0)}%
                </Text>
                <View style={styles.progressBarBackground}>
                  <View 
                    style={[
                      styles.progressBarFill, 
                      { width: `${progress}%` }
                    ]} 
                  />
                </View>
              </View>
            ))}
          </View>
        )}
        
        {permitData && (
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>📍 {permitData.propertyAddress}</Text>
            <Text style={styles.infoText}>🔧 {permitData.systemType}</Text>
           
          </View>
        )}

        {/* 📄 Contrato de mantenimiento: firmado digital, documento cargado (ej. firmado en papel) o falta */}
        {visitData.work && 'maintenanceContractSignedUrl' in visitData.work && (() => {
          const w = visitData.work;
          if (w.maintenanceContractSignedUrl) {
            return (
              <TouchableOpacity style={styles.contractButton} onPress={() => handleOpenPdf(w.maintenanceContractSignedUrl)}>
                <Ionicons name="document-text-outline" size={22} color="#065f46" />
                <View style={{ marginLeft: 8, flex: 1 }}>
                  <Text style={styles.contractButtonText}>Contrato de mantenimiento firmado</Text>
                  {w.maintenanceContractSignedAt && (
                    <Text style={styles.contractSubtext}>
                      Firmado el {new Date(w.maintenanceContractSignedAt).toLocaleDateString('es-ES')}
                    </Text>
                  )}
                </View>
                <Ionicons name="open-outline" size={18} color="#065f46" />
              </TouchableOpacity>
            );
          }
          if (w.maintenanceServiceUrl) {
            // Contrato cargado a mano (firmado en papel): se muestra igual que el firmado
            return (
              <TouchableOpacity style={styles.contractButton} onPress={() => handleOpenPdf(w.maintenanceServiceUrl)}>
                <Ionicons name="document-text-outline" size={22} color="#065f46" />
                <View style={{ marginLeft: 8, flex: 1 }}>
                  <Text style={styles.contractButtonText}>Contrato de mantenimiento</Text>
                </View>
                <Ionicons name="open-outline" size={18} color="#065f46" />
              </TouchableOpacity>
            );
          }
          return (
            <View style={styles.contractMissing}>
              <Text style={styles.contractMissingText}>⚠️ Sin contrato de mantenimiento</Text>
            </View>
          );
        })()}

        <View style={styles.visitInfo}>
          <Text style={styles.infoText}>
            📅 Fecha: {visitData.scheduledDate ? new Date(visitData.scheduledDate + 'T12:00:00').toLocaleDateString('es-ES') : 'N/A'}
          </Text>
          <Text style={styles.infoText}>
            🔢 Visita #{visitData.visitNumber}
          </Text>
        </View>

        {/* Botones de PDFs */}
        {(permitData?.permitPdfUrl || permitData?.pdfData || permitData?.optionalDocsUrl || permitData?.optionalDocs) && (
          <View style={styles.pdfButtonsContainer}>
            {(permitData?.permitPdfUrl || permitData?.pdfData) && (
              <TouchableOpacity
                onPress={() => handleOpenPdf(permitData.permitPdfUrl || permitData.pdfData)}
                style={styles.pdfButton}
              >
                <View style={styles.pdfIconContainer}>
                  <Ionicons name="document-text-outline" size={40} color="#4B5563" />
                </View>
                <Text style={styles.pdfButtonText}>PDF Permit</Text>
              </TouchableOpacity>
            )}

            {(permitData?.optionalDocsUrl || permitData?.optionalDocs) && (
              <TouchableOpacity
                onPress={() => handleOpenPdf(permitData.optionalDocsUrl || permitData.optionalDocs)}
                style={styles.pdfButton}
              >
                <View style={styles.pdfIconContainer}>
                  <Ionicons name="document-attach-outline" size={40} color="#4B5563" />
                </View>
                <Text style={styles.pdfButtonText}>PDF Site Plan</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

   

      {/* Fecha de Inspección */}
      <View style={styles.section}>
        <View style={[styles.dateSection, { backgroundColor: '#EBF5FF', padding: 16, borderRadius: 8, borderWidth: 2, borderColor: '#3B82F6' }]}>
          <Text style={[styles.sectionTitle, { color: '#1E40AF', marginBottom: 8 }]}>
            Fecha de Inspección *
          </Text>
          <TextInput
            style={[styles.input, { borderWidth: 2, borderColor: '#3B82F6', fontWeight: 'bold' }]}
            value={formData.actualVisitDate}
            onChangeText={(value) => handleInputChange('actualVisitDate', value)}
            placeholder="YYYY-MM-DD"
          />
          <Text style={{ fontSize: 12, color: '#1E40AF', marginTop: 4 }}>
            Formato: Año-Mes-Día (Ej: 2025-11-22)
          </Text>
        </View>
      </View>

      {/* Niveles del Tanque */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Niveles del Tanque</Text>
        
        <View style={styles.fieldCard}>
          <Text style={styles.inputLabel}>Nivel entrada tanque (FOTO)</Text>
          <TextInput
            style={styles.input}
            value={formData.tank_inlet_level}
            onChangeText={(value) => handleInputChange('tank_inlet_level', value)}
            placeholder="Ej: 12 pulgadas"
          />
          
          <Text style={styles.inputLabel}>Observaciones nivel entrada</Text>
          <TextInput
            style={styles.textArea}
            value={formData.tank_inlet_notes}
            onChangeText={(value) => handleInputChange('tank_inlet_notes', value)}
            placeholder="Agregar observaciones..."
            multiline
            numberOfLines={2}
          />
          
          <TouchableOpacity 
            style={styles.mediaButton}
            onPress={() => handleMediaAdd('tank_inlet_level')}
          >
            <Text style={styles.mediaButtonText}>
              📷 Adjuntar Foto {files.tank_inlet_level?.length > 0 && `(${files.tank_inlet_level.length})`}
            </Text>
          </TouchableOpacity>

          {/* Miniaturas de fotos */}
          {files.tank_inlet_level?.length > 0 && (
            <View style={styles.thumbnailContainer}>
              <Text style={styles.thumbnailTitle}>Fotos adjuntas:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbnailScroll}>
                {files.tank_inlet_level.map((file, index) => (
                  <View key={index} style={styles.thumbnailWrapper}>
                    <Image 
                      source={{ uri: file.uri }} 
                      style={styles.thumbnail}
                      resizeMode="cover"
                    />
                    <Text style={styles.thumbnailIndex}>{index + 1}</Text>
                    <TouchableOpacity
                      style={styles.thumbnailDeleteButton}
                      onPress={() => handleMediaRemove('tank_inlet_level', index)}
                    >
                      <Ionicons name="close-circle" size={24} color="#e74c3c" />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        </View>

        <View style={styles.fieldCard}>
          <Text style={styles.inputLabel}>Nivel salida tanque (FOTO)</Text>
          <TextInput
            style={styles.input}
            value={formData.tank_outlet_level}
            onChangeText={(value) => handleInputChange('tank_outlet_level', value)}
            placeholder="Ej: 8 pulgadas"
          />
          
          <Text style={styles.inputLabel}>Observaciones nivel salida</Text>
          <TextInput
            style={styles.textArea}
            value={formData.tank_outlet_notes}
            onChangeText={(value) => handleInputChange('tank_outlet_notes', value)}
            placeholder="Agregar observaciones..."
            multiline
            numberOfLines={2}
          />
          
          <TouchableOpacity 
            style={styles.mediaButton}
            onPress={() => handleMediaAdd('tank_outlet_level')}
          >
            <Text style={styles.mediaButtonText}>
              📷 Adjuntar Foto {files.tank_outlet_level?.length > 0 && `(${files.tank_outlet_level.length})`}
            </Text>
          </TouchableOpacity>

          {/* Miniaturas de fotos */}
          {files.tank_outlet_level?.length > 0 && (
            <View style={styles.thumbnailContainer}>
              <Text style={styles.thumbnailTitle}>Fotos adjuntas:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbnailScroll}>
                {files.tank_outlet_level.map((file, index) => (
                  <View key={index} style={styles.thumbnailWrapper}>
                    <Image 
                      source={{ uri: file.uri }} 
                      style={styles.thumbnail}
                      resizeMode="cover"
                    />
                    <Text style={styles.thumbnailIndex}>{index + 1}</Text>
                    <TouchableOpacity
                      style={styles.thumbnailDeleteButton}
                      onPress={() => handleMediaRemove('tank_outlet_level', index)}
                    >
                      <Ionicons name="close-circle" size={24} color="#e74c3c" />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      </View>

      {/* Inspección General */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Inspección General</Text>
        
        <CheckboxFieldNoMedia
          label="¿Olores fuertes?"
          value={formData.strong_odors}
          notesValue={formData.strong_odors_notes}
          onCheckChange={(val) => handleInputChange('strong_odors', val)}
          onNotesChange={(val) => handleInputChange('strong_odors_notes', val)}
        />

        <CheckboxField
          label="¿Nivel de agua correcto?"
          value={formData.water_level_ok}
          notesValue={formData.water_level_notes}
          onCheckChange={(val) => handleInputChange('water_level_ok', val)}
          onNotesChange={(val) => handleInputChange('water_level_notes', val)}
          onMediaAdd={() => handleMediaAdd('water_level_ok')}
          onMediaRemove={(index) => handleMediaRemove('water_level_ok', index)}
          mediaCount={files.water_level_ok?.length || 0}
          mediaFiles={files.water_level_ok || []}
        />

        <CheckboxField
          label="¿Fugas visibles?"
          value={formData.visible_leaks}
          notesValue={formData.visible_leaks_notes}
          onCheckChange={(val) => handleInputChange('visible_leaks', val)}
          onNotesChange={(val) => handleInputChange('visible_leaks_notes', val)}
          onMediaAdd={() => handleMediaAdd('visible_leaks')}
          onMediaRemove={(index) => handleMediaRemove('visible_leaks', index)}
          mediaCount={files.visible_leaks?.length || 0}
          mediaFiles={files.visible_leaks || []}
        />

        <CheckboxField
          label="¿Área alrededor seca?"
          value={formData.area_around_dry}
          notesValue={formData.area_around_notes}
          onCheckChange={(val) => handleInputChange('area_around_dry', val)}
          onNotesChange={(val) => handleInputChange('area_around_notes', val)}
          onMediaAdd={() => handleMediaAdd('area_around_dry')}
          onMediaRemove={(index) => handleMediaRemove('area_around_dry', index)}
          mediaCount={files.area_around_dry?.length || 0}
          mediaFiles={files.area_around_dry || []}
        />

        <CheckboxField
          label="¿T de inspección cap verde?"
          value={formData.cap_green_inspected}
          notesValue={formData.cap_green_notes}
          onCheckChange={(val) => handleInputChange('cap_green_inspected', val)}
          onNotesChange={(val) => handleInputChange('cap_green_notes', val)}
          onMediaAdd={() => handleMediaAdd('cap_green_inspected')}
          onMediaRemove={(index) => handleMediaRemove('cap_green_inspected', index)}
          mediaCount={files.cap_green_inspected?.length || 0}
          mediaFiles={files.cap_green_inspected || []}
        />

        <CheckboxField
          label="¿Necesita bombeo?"
          value={formData.needs_pumping}
          notesValue={formData.needs_pumping_notes}
          onCheckChange={(val) => handleInputChange('needs_pumping', val)}
          onNotesChange={(val) => handleInputChange('needs_pumping_notes', val)}
          onMediaAdd={() => handleMediaAdd('needs_pumping')}
          onMediaRemove={(index) => handleMediaRemove('needs_pumping', index)}
          mediaCount={files.needs_pumping?.length || 0}
          mediaFiles={files.needs_pumping || []}
        />
      </View>

      {/* Sistema ATU - SIEMPRE VISIBLE */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Sistema ATU</Text>
          
          <CheckboxField
            label="¿Blower funcionando?"
            value={formData.blower_working}
            notesValue={formData.blower_working_notes}
            onCheckChange={(val) => handleInputChange('blower_working', val)}
            onNotesChange={(val) => handleInputChange('blower_working_notes', val)}
            onMediaAdd={() => handleMediaAdd('blower_working')}
            onMediaRemove={(index) => handleMediaRemove('blower_working', index)}
            mediaCount={files.blower_working?.length || 0}
            mediaFiles={files.blower_working || []}
          />

          <CheckboxField
            label="¿Filtro del blower limpio?"
            value={formData.blower_filter_clean}
            notesValue={formData.blower_filter_notes}
            onCheckChange={(val) => handleInputChange('blower_filter_clean', val)}
            onNotesChange={(val) => handleInputChange('blower_filter_notes', val)}
            onMediaAdd={() => handleMediaAdd('blower_filter_clean')}
            onMediaRemove={(index) => handleMediaRemove('blower_filter_clean', index)}
            mediaCount={files.blower_filter_clean?.length || 0}
            mediaFiles={files.blower_filter_clean || []}
          />

          <CheckboxField
            label="¿Difusores burbujeando?"
            value={formData.diffusers_bubbling}
            notesValue={formData.diffusers_bubbling_notes}
            onCheckChange={(val) => handleInputChange('diffusers_bubbling', val)}
            onNotesChange={(val) => handleInputChange('diffusers_bubbling_notes', val)}
            onMediaAdd={() => handleMediaAdd('diffusers_bubbling')}
            onMediaRemove={(index) => handleMediaRemove('diffusers_bubbling', index)}
            mediaCount={files.diffusers_bubbling?.length || 0}
            mediaFiles={files.diffusers_bubbling || []}
          />

          <CheckboxField
            label="¿Agua clarificada salida tanque?"
            value={formData.clarified_water_outlet}
            notesValue={formData.clarified_water_notes}
            onCheckChange={(val) => handleInputChange('clarified_water_outlet', val)}
            onNotesChange={(val) => handleInputChange('clarified_water_notes', val)}
            onMediaAdd={() => handleMediaAdd('clarified_water_outlet')}
            onMediaRemove={(index) => handleMediaRemove('clarified_water_outlet', index)}
            mediaCount={files.clarified_water_outlet?.length || 0}
            mediaFiles={files.clarified_water_outlet || []}
          />

          <CheckboxField
            label="¿Bomba de descarga OK?"
            value={formData.discharge_pump_ok}
            notesValue={formData.discharge_pump_notes}
            onCheckChange={(val) => handleInputChange('discharge_pump_ok', val)}
            onNotesChange={(val) => handleInputChange('discharge_pump_notes', val)}
            onMediaAdd={() => handleMediaAdd('discharge_pump_ok')}
            onMediaRemove={(index) => handleMediaRemove('discharge_pump_ok', index)}
            mediaCount={files.discharge_pump_ok?.length || 0}
            mediaFiles={files.discharge_pump_ok || []}
          />
        </View>

      {/* Lift Station - CONDICIONAL */}
      {showLiftStation && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🔌 Lift Station</Text>
          
          {/* Control de visibilidad */}
          <View style={styles.checkboxContainer}>
            <View style={styles.checkboxHeader}>
              <Switch
                value={formData.has_lift_station}
                onValueChange={(val) => handleInputChange('has_lift_station', val)}
                trackColor={{ false: '#ccc', true: '#4CAF50' }}
                thumbColor={formData.has_lift_station ? '#fff' : '#f4f3f4'}
              />
              <Text style={styles.checkboxLabel}>¿Tiene Lift Station?</Text>
            </View>
          </View>

          {/* Campos solo si tiene Lift Station */}
          {formData.has_lift_station && (
            <>
              <CheckboxField
                label="¿Panel alarma funcionando? (FOTO)"
                value={formData.alarm_working}
                notesValue={formData.alarm_working_notes}
                onCheckChange={(val) => handleInputChange('alarm_working', val)}
                onNotesChange={(val) => handleInputChange('alarm_working_notes', val)}
                onMediaAdd={() => handleMediaAdd('alarm_working')}
                onMediaRemove={(index) => handleMediaRemove('alarm_working', index)}
                mediaCount={files.alarm_working?.length || 0}
                mediaFiles={files.alarm_working || []}
              />

              <CheckboxField
                label="¿Bomba funcionando?"
                value={formData.pump_running}
                notesValue={formData.pump_running_notes}
                onCheckChange={(val) => handleInputChange('pump_running', val)}
                onNotesChange={(val) => handleInputChange('pump_running_notes', val)}
                onMediaAdd={() => handleMediaAdd('pump_running')}
                onMediaRemove={(index) => handleMediaRemove('pump_running', index)}
                mediaCount={files.pump_running?.length || 0}
                mediaFiles={files.pump_running || []}
              />

              <CheckboxField
                label="¿Flotante en buena condición?"
                value={formData.float_switches}
                notesValue={formData.float_switches_notes}
                onCheckChange={(val) => handleInputChange('float_switches', val)}
                onNotesChange={(val) => handleInputChange('float_switches_notes', val)}
                onMediaAdd={() => handleMediaAdd('float_switches')}
                onMediaRemove={(index) => handleMediaRemove('float_switches', index)}
                mediaCount={files.float_switches?.length || 0}
                mediaFiles={files.float_switches || []}
              />
            </>
          )}
        </View>
      )}

      {/* PBTS - CONDICIONAL */}
      {showPBTS && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>PBTS - Muestras de Well Points (FOTO)</Text>
          
          {/* Control de visibilidad */}
          <View style={styles.checkboxContainer}>
            <View style={styles.checkboxHeader}>
              <Switch
                value={formData.has_pbts}
                onValueChange={(val) => handleInputChange('has_pbts', val)}
                trackColor={{ false: '#ccc', true: '#4CAF50' }}
                thumbColor={formData.has_pbts ? '#fff' : '#f4f3f4'}
              />
              <Text style={styles.checkboxLabel}>¿Tiene PBTS (Pozos)?</Text>
            </View>
          </View>

          {/* Campos solo si tiene PBTS */}
          {formData.has_pbts && (
            <>
              <Text style={styles.inputLabel}>Cantidad de Well Points Encontrados</Text>
              <TextInput
                style={styles.input}
                value={formData.well_points_quantity}
                onChangeText={(value) => handleInputChange('well_points_quantity', value)}
                placeholder="Ingrese la cantidad"
                keyboardType="number-pad"
              />

              {/* Muestra 1 */}
              <View style={styles.wellSampleCard}>
                <Text style={styles.wellSampleTitle}>📸 Muestra 1 (FOTO)</Text>
                
                <Text style={styles.inputLabel}>Observaciones</Text>
                <TextInput
                  style={styles.textArea}
                  value={formData.well_sample_1_observations}
                  onChangeText={(value) => handleInputChange('well_sample_1_observations', value)}
                  placeholder="Observaciones de la muestra..."
                  multiline
                  numberOfLines={3}
                />
                
                <TouchableOpacity
                  style={styles.photoButton}
                  onPress={() => handleWellSampleFile(1)}
                >
                  <Text style={styles.photoButtonText}>
                    {wellSampleFiles.sample1 ? '✅ Foto agregada' : '📸 Agregar foto'}
                  </Text>
                </TouchableOpacity>
                
                {wellSampleFiles.sample1 && (
                  <View style={{ position: 'relative' }}>
                    <Image
                      source={{ uri: wellSampleFiles.sample1.uri }}
                      style={styles.previewImage}
                    />
                    <TouchableOpacity
                      style={styles.previewDeleteButton}
                      onPress={() => handleWellSampleRemove(1)}
                    >
                      <Ionicons name="close-circle" size={32} color="#e74c3c" />
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Muestra 2 */}
              <View style={styles.wellSampleCard}>
                <Text style={styles.wellSampleTitle}>📸 Muestra 2 (FOTO)</Text>
                
                <Text style={styles.inputLabel}>Observaciones</Text>
                <TextInput
                  style={styles.textArea}
                  value={formData.well_sample_2_observations}
                  onChangeText={(value) => handleInputChange('well_sample_2_observations', value)}
                  placeholder="Observaciones de la muestra..."
                  multiline
                  numberOfLines={3}
                />
                
                <TouchableOpacity
                  style={styles.photoButton}
                  onPress={() => handleWellSampleFile(2)}
                >
                  <Text style={styles.photoButtonText}>
                    {wellSampleFiles.sample2 ? '✅ Foto agregada' : '📸 Agregar foto'}
                  </Text>
                </TouchableOpacity>
                
                {wellSampleFiles.sample2 && (
                  <View style={{ position: 'relative' }}>
                    <Image
                      source={{ uri: wellSampleFiles.sample2.uri }}
                      style={styles.previewImage}
                    />
                    <TouchableOpacity
                      style={styles.previewDeleteButton}
                      onPress={() => handleWellSampleRemove(2)}
                    >
                      <Ionicons name="close-circle" size={32} color="#e74c3c" />
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Muestra 3 */}
              <View style={styles.wellSampleCard}>
                <Text style={styles.wellSampleTitle}>📸 Muestra 3 (FOTO)</Text>
                
                <Text style={styles.inputLabel}>Observaciones</Text>
                <TextInput
                  style={styles.textArea}
                  value={formData.well_sample_3_observations}
                  onChangeText={(value) => handleInputChange('well_sample_3_observations', value)}
                  placeholder="Observaciones de la muestra..."
                  multiline
                  numberOfLines={3}
                />
                
                <TouchableOpacity
                  style={styles.photoButton}
                  onPress={() => handleWellSampleFile(3)}
                >
                  <Text style={styles.photoButtonText}>
                    {wellSampleFiles.sample3 ? '✅ Foto agregada' : '📸 Agregar foto'}
                  </Text>
                </TouchableOpacity>
                
                {wellSampleFiles.sample3 && (
                  <View style={{ position: 'relative' }}>
                    <Image
                      source={{ uri: wellSampleFiles.sample3.uri }}
                      style={styles.previewImage}
                    />
                    <TouchableOpacity
                      style={styles.previewDeleteButton}
                      onPress={() => handleWellSampleRemove(3)}
                    >
                      <Ionicons name="close-circle" size={32} color="#e74c3c" />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </>
          )}
        </View>
      )}

      {/* Observaciones Generales */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Observaciones Generales</Text>
        
        <Text style={styles.inputLabel}>Notas Generales</Text>
        <TextInput
          style={[styles.textArea, { height: 100 }]}
          value={formData.general_notes}
          onChangeText={(value) => handleInputChange('general_notes', value)}
          placeholder="Agregue observaciones generales aquí..."
          multiline
          numberOfLines={4}
        />

        <TouchableOpacity
          style={styles.videoButton}
          onPress={handleSystemVideo}
        >
          <Text style={styles.videoButtonText}>
            🎬 {systemVideo ? '✅ Video grabado' : 'Grabar video del sistema'}
          </Text>
        </TouchableOpacity>
        
        {/* Mostrar video si existe */}
        {systemVideo && (
          <View style={styles.videoPreviewContainer} key={`video-${systemVideo.timestamp || Date.now()}`}>
            <Text style={styles.videoPreviewLabel}>Vista previa del video:</Text>
            <Video
              key={`video-player-${systemVideo.timestamp || Date.now()}`}
              source={{ uri: systemVideo.uri }}
              style={styles.videoPreview}
              useNativeControls
              resizeMode="contain"
              isLooping={false}
            />
            <TouchableOpacity
              style={styles.removeVideoButton}
              onPress={() => {
                Alert.alert(
                  'Eliminar video',
                  '¿Estás seguro de que quieres eliminar este video?',
                  [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Eliminar',
                      style: 'destructive',
                      onPress: () => setSystemVideo(null)
                    }
                  ]
                );
              }}
            >
              <Text style={styles.removeVideoButtonText}>🗑️ Eliminar Video</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 🆕 Imagen Final del Sistema Completo */}
        <Text style={[styles.inputLabel, { marginTop: 20, color: '#d32f2f', fontWeight: 'bold' }]}>
          📸 Imagen Final del Sistema Completo *
        </Text>
        <Text style={{ fontSize: 12, color: '#666', marginBottom: 10 }}>
          (Obligatoria para completar la visita)
        </Text>
        
        <TouchableOpacity
          style={[styles.videoButton, { backgroundColor: finalSystemImage ? '#7b1fa2' : '#9c27b0' }]}
          onPress={handleFinalSystemImage}
        >
          <Text style={styles.videoButtonText}>
            📷 {finalSystemImage ? '✅ Imagen capturada' : 'Tomar foto final del sistema'}
          </Text>
        </TouchableOpacity>
        
        {finalSystemImage && (
          <View style={styles.imagePreviewContainer}>
            <Text style={styles.videoPreviewLabel}>Vista previa de la imagen:</Text>
            <Image
              source={{ uri: finalSystemImage.uri }}
              style={{ width: '100%', height: 300, borderRadius: 10, marginTop: 10 }}
              resizeMode="contain"
            />
            <TouchableOpacity
              style={styles.removeVideoButton}
              onPress={() => {
                Alert.alert(
                  'Eliminar imagen',
                  '¿Estás seguro de que quieres eliminar esta imagen?',
                  [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Eliminar',
                      style: 'destructive',
                      onPress: () => setFinalSystemImage(null)
                    }
                  ]
                );
              }}
            >
              <Text style={styles.removeVideoButtonText}>🗑️ Eliminar Imagen</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Botones de acción */}
      <View style={styles.actionButtons}>
        {/* Banner de edición para visitas completadas */}
        {isEditing && isCompletedVisit && (
          <View style={styles.editingBanner}>
            <Ionicons name="create-outline" size={18} color="#1E40AF" />
            <Text style={styles.editingBannerText}>
              Editando mantenimiento completado — los cambios se guardarán al presionar el botón
            </Text>
          </View>
        )}

        {/* 🆕 Indicador de cola de imágenes */}
        {queueStatus.pending > 0 && (
          <View style={styles.queueIndicator}>
            <ActivityIndicator size="small" color="#FF9800" />
            <Text style={styles.queueText}>
              📤 {queueStatus.pending} imagen(es) pendiente(s)
            </Text>
          </View>
        )}

        {/* Botón Guardar / Actualizar */}
        <TouchableOpacity
          style={[
            isEditing && isCompletedVisit ? styles.updateButton : styles.saveProgressButton, 
            submitting && styles.buttonDisabled
          ]}
          onPress={() => {
          if (__DEV__) console.log(isEditing ? 'Actualizar' : 'Guardar progreso');
            handleSubmit(isEditing && isCompletedVisit ? true : false);
          }}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : isEditing && isCompletedVisit ? (
            <>
              <Text style={styles.updateButtonText}>📝 Guardar Cambios</Text>
              <Text style={styles.buttonSubtext}>Actualizar mantenimiento completado</Text>
            </>
          ) : (
            <>
              <Text style={styles.saveProgressButtonText}>💾 Guardar Progreso</Text>
              <Text style={styles.buttonSubtext}>Se guarda automáticamente cada 30s</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Botón Marcar como Completado - solo si NO es edición de completado */}
        {!(isEditing && isCompletedVisit) && (
          <TouchableOpacity
            style={[styles.completeButton, submitting && styles.buttonDisabled]}
            onPress={() => {
              if (__DEV__) console.log('Completar visita');
              handleSubmit(true);
            }}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Text style={styles.completeButtonText}>✅ Marcar como Completado</Text>
                <Text style={styles.buttonSubtext}>Finalizar visita</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* 🚫 Rechazo del cliente / 🚪 No había nadie - solo visitas sin completar */}
        {!isCompletedVisit && !isEditing && (
          <VisitCancelActions
            visitId={visit.id}
            propertyAddress={permitData?.propertyAddress || visitData.work?.propertyAddress}
            onDone={() => {
              stopAutosave();
              clearOfflineData(visit.id).catch(() => {});
              navigation.goBack();
            }}
          />
        )}
      </View>

      <View style={{ height: 40 }} />

      {/* Visor de PDF */}
      <PdfViewer
        visible={pdfViewerVisible}
        fileUri={selectedPdfUri}
        onClose={() => {
          setPdfViewerVisible(false);
          setSelectedPdfUri(null);
          if (selectedPdfUri) {
            FileSystem.deleteAsync(selectedPdfUri, { idempotent: true })
              .catch(err => console.error("Error al eliminar PDF temporal:", err));
          }
        }}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  // � ESTILOS PARA INDICADORES DE PROGRESO DE UPLOAD
  uploadProgressContainer: {
    backgroundColor: '#FFF3E0',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  progressBar: {
    marginBottom: 8,
  },
  progressText: {
    fontSize: 13,
    color: '#E65100',
    fontWeight: '500',
    marginBottom: 4,
  },
  progressBarBackground: {
    height: 4,
    backgroundColor: '#FFCC80',
    borderRadius: 2,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#FF9800',
    borderRadius: 2,
  },
  errorText: {
    fontSize: 16,
    color: '#d32f2f',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  header: {
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1976d2',
    marginBottom: 16,
  },
  infoCard: {
    backgroundColor: '#f0f8ff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#1976d2',
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    color: '#555',
    marginBottom: 4,
  },
  visitInfo: {
    backgroundColor: '#fff9e6',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#ffa000',
  },
  contractButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#d1fae5',
    borderWidth: 1,
    borderColor: '#6ee7b7',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  contractButtonText: {
    color: '#065f46',
    fontWeight: 'bold',
    fontSize: 14,
  },
  contractSubtext: {
    color: '#047857',
    fontSize: 12,
    marginTop: 2,
  },
  contractMissing: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    padding: 10,
    marginTop: 12,
  },
  contractMissingText: {
    color: '#991b1b',
    fontWeight: '600',
    fontSize: 13,
    textAlign: 'center',
  },
  pdfButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    gap: 24,
  },
  pdfButton: {
    alignItems: 'center',
  },
  pdfIconContainer: {
    width: 80,
    height: 80,
    backgroundColor: '#e5e7eb',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  pdfButtonText: {
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
    color: '#4B5563',
  },
  infoBox: {
    backgroundColor: '#E3F2FD',
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 12,
    borderRadius: 8,
  },
  infoBoxTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
    marginBottom: 8,
  },
  infoBoxText: {
    fontSize: 13,
    color: '#1976D2',
    marginBottom: 4,
    lineHeight: 20,
  },
  section: {
    backgroundColor: '#fff',
    marginTop: 12,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 8,
  },
  textArea: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
    marginBottom: 8,
  },
  checkboxContainer: {
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  fieldCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ddd',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  checkboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkboxLabel: {
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
    flex: 1,
  },
  checkboxDetails: {
    marginTop: 12,
    paddingLeft: 12,
  },
  mediaButton: {
    backgroundColor: '#1976d2',
    padding: 10,
    borderRadius: 6,
    marginTop: 8,
    alignItems: 'center',
  },
  mediaButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  wellSampleCard: {
    backgroundColor: '#f0f8ff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#90caf9',
  },
  wellSampleTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1976d2',
    marginBottom: 8,
  },
  photoButton: {
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  photoButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  previewImage: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginTop: 8,
    resizeMode: 'cover',
  },
  videoButton: {
    backgroundColor: '#9c27b0',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  videoButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  videoPreviewContainer: {
    marginTop: 16,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    borderWidth: 2,
    borderColor: '#9c27b0',
  },
  videoPreviewLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  videoPreview: {
    width: '100%',
    height: 200,
    backgroundColor: '#000',
    borderRadius: 8,
  },
  removeVideoButton: {
    backgroundColor: '#f44336',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  removeVideoButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  actionButtons: {
    flexDirection: 'column',
    padding: 16,
    gap: 12,
  },
  debugButton: {
    backgroundColor: '#FF9800',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#F57C00',
  },
  debugButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  saveProgressButton: {
    backgroundColor: '#757575',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveProgressButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  completeButton: {
    backgroundColor: '#4CAF50',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  completeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  buttonSubtext: {
    color: '#fff',
    fontSize: 12,
    marginTop: 4,
    opacity: 0.9,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  editingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DBEAFE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  editingBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#1E40AF',
    fontWeight: '500',
  },
  updateButton: {
    backgroundColor: '#2563EB',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  updateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  submitButton: {
    flex: 2,
    backgroundColor: '#1976d2',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#90caf9',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  thumbnailContainer: {
    marginTop: 12,
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    padding: 8,
  },
  thumbnailTitle: {
    fontSize: 12,
    color: '#666',
    marginBottom: 8,
    fontWeight: '600',
  },
  thumbnailScroll: {
    flexDirection: 'row',
  },
  thumbnailWrapper: {
    marginRight: 8,
    position: 'relative',
  },
  thumbnail: {
    width: 80,
    height: 80,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  thumbnailIndex: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  // 🆕 Estilos para autosave y cola
  autosaveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  autosaveText: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '500',
    flex: 1,
  },
  queueIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  queueText: {
    fontSize: 12,
    color: '#FF9800',
    fontWeight: '500',
    flex: 1,
  },
  forceSaveButton: {
    backgroundColor: '#2196F3',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  forceSaveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default MaintenanceFormScreen;

