import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  SafeAreaView, 
  ActivityIndicator, 
  Alert, 
  TextInput, 
  Linking, 
  Platform, 
  Animated, 
  Dimensions,
  KeyboardAvoidingView,
  Image
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { 
  User, 
  MapPin, 
  Phone, 
  Car, 
  Check, 
  Calendar, 
  ArrowRight, 
  ArrowLeft,
  Navigation, 
  Clock, 
  HelpCircle,
  Info,
  CheckCircle2,
  Map,
  Repeat,
  Mail
} from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';

// Configuration Supabase
const supabaseUrl = 'https://kmxtbcgsjjeuswwqjvst.supabase.co';
const supabaseAnonKey = 'sb_publishable_PHjCHgzdVfBQySglzyS8ow_5LBbAeK_';
const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false },
});

const { width, height } = Dimensions.get('window');

const COLORS = {
  primary: '#064e3b', // Vert émeraude profond
  secondary: '#b45309', // Or/Ambre
  bg: '#fefce8',       // Crème
  white: '#ffffff',
  text: '#0f172a',
  muted: '#64748b',
  border: '#e2e8f0',
  success: '#059669',
  error: '#dc2626'
};

export default function App() {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [activeField, setActiveField] = useState(null);
  const [history, setHistory] = useState([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    departure: '',
    destination: '',
    date: new Date().toISOString().split('T')[0],
    time: '14:00',
    pickupTime: '13:30',
    returnPickupTime: '',
    tripType: 'Aller Simple',
    motif: 'Médecin',
  });

  // Animation states
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Recharger le téléphone au démarrage
  useEffect(() => {
    loadSavedPhone();
  }, []);

  const loadSavedPhone = async () => {
    try {
      const savedPhone = await AsyncStorage.getItem('@user_phone');
      if (savedPhone) {
        setFormData(prev => ({ ...prev, phone: savedPhone }));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadHistory = async () => {
    setIsHistoryOpen(true);
    // On ne garde que les chiffres
    let digits = formData.phone.replace(/\D/g, '');
    
    // On prend les 9 derniers chiffres (le cœur du numéro français)
    if (digits.length < 9) {
      return;
    }
    const searchPattern = digits.slice(-9);
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('reservations')
        .select('*')
        .order('appointment_date', { ascending: false });
      
      if (error) throw error;
      
      const filtered = (data || []).filter(item => {
        if (!item.phone) return false;
        const dbDigits = item.phone.toString().replace(/\D/g, '');
        return dbDigits.endsWith(searchPattern);
      });

      // Groupement par jour
      const grouped = filtered.reduce((acc, item) => {
        const date = item.appointment_date || 'Date inconnue';
        if (!acc[date]) acc[date] = [];
        acc[date].push(item);
        return acc;
      }, {});

      setHistory(Object.entries(grouped));
      setIsHistoryOpen(true);
    } catch (e) {
      console.error(e);
      Alert.alert("Erreur", "Problème d'accès à la base de données.");
    } finally {
      setLoading(false);
    }
  };

  // LOGIQUE DE STATUT DYNAMIQUE (Retards)
  const getStatusInfo = (item) => {
    if (item.status === 'Terminée') return { label: 'Terminée', color: '#475569', bg: '#e2e8f0' };
    
    const now = new Date();
    const tripDate = item.appointment_date;
    const tripTime = item.pickup_time || item.appointment_time || '00:00';
    const tripDateTime = new Date(`${tripDate}T${tripTime}`);
    
    if (item.status === 'Validée' && now > tripDateTime) {
      const diffMs = now - tripDateTime;
      const diffMins = Math.floor(diffMs / 60000);
      return { 
        label: diffMins > 30 ? 'Retard Important' : 'En retard', 
        color: '#ef4444', 
        bg: '#fee2e2' 
      };
    }
    
    return { label: item.status || 'Validée', color: '#166534', bg: '#dcfce7' };
  };

  // ECOUTE REALTIME POUR LES NOTIFICATIONS
  useEffect(() => {
    if (!formData.phone || formData.phone.length < 10) return;

    const cleanPhone = formData.phone.replace(/\D/g, '').slice(-9);
    
    const channel = supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'reservations',
        },
        (payload) => {
          const updatedTrip = payload.new;
          const tripPhone = updatedTrip.phone ? updatedTrip.phone.toString().replace(/\D/g, '') : '';
          
          if (tripPhone.endsWith(cleanPhone)) {
             Alert.alert(
               "🔔 Mise à jour La Reinette",
               `Le statut de votre trajet vers ${updatedTrip.destination} est maintenant : ${updatedTrip.status}`,
               [{ text: "Voir", onPress: () => { setSelectedTrip(updatedTrip); loadHistory(); } }]
             );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [formData.phone]);

  const transitionTo = (nextStep) => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setStep(nextStep);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    });
  };

  const handleInputChange = (name, value) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const fetchSuggestions = async (query) => {
    if (query.length < 3) return;
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&countrycodes=fr`);
      const data = await response.json();
      setSuggestions(data);
    } catch (error) {
      console.error(error);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      // Sauvegarder le téléphone localement
      await AsyncStorage.setItem('@user_phone', formData.phone);

      const { error } = await supabase.from('reservations').insert([{
        name: formData.name,
        phone: formData.phone,
        email: formData.email,
        trip_type: formData.tripType,
        departure: formData.departure,
        destination: formData.destination,
        motif: formData.motif,
        appointment_date: formData.date,
        appointment_time: formData.time,
        pickup_time: formData.pickupTime,
        return_time: formData.tripType === 'Aller-Retour' ? formData.returnPickupTime : null,
        status: 'Validée',
        estimated_price: 0
      }]);

      if (error) throw error;
      
      // Charger l'historique et ouvrir directement la vue des courses
      await loadHistory();
      setStep(0); // On revient à l'accueil en arrière-plan
      setIsHistoryOpen(true); 
    } catch (error) {
      Alert.alert("Erreur", "Impossible d'envoyer la réservation. Veuillez vérifier votre connexion et réessayer.");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // UI Components
  const ProgressBar = () => (
    <View style={styles.progressContainer}>
      {[0, 1, 2, 3].map((s) => (
        <View 
          key={s} 
          style={[
            styles.progressStep, 
            step >= s && { backgroundColor: COLORS.primary },
            step === s && { width: 30 }
          ]} 
        />
      ))}
    </View>
  );

  const Header = ({ title, subtitle, showBack = true }) => (
    <View style={styles.header}>
      {showBack && (
        <TouchableOpacity onPress={() => transitionTo(step - 1)} style={styles.backButton}>
          <ArrowLeft size={24} color={COLORS.primary} />
        </TouchableOpacity>
      )}
      <Text style={styles.headerTitle}>{title}</Text>
      <Text style={styles.headerSubtitle}>{subtitle}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <Animated.View style={[styles.main, { opacity: fadeAnim }]}>
        
        {/* STEP 0: ELIGIBILITY */}
        {step === 0 && (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.centerContent}>
            <View style={styles.heroImageContainer}>
              <Car size={80} color={COLORS.primary} strokeWidth={1} />
            </View>
            <Text style={styles.heroTitle}>La Reinette</Text>
            <Text style={styles.heroSubtitle}>Transport Senior & Sérénité</Text>
            
            <View style={styles.card}>
              <Info size={24} color={COLORS.secondary} style={{ marginBottom: 12 }} />
              <Text style={styles.cardText}>
                Le service est réservé aux résidents de Bourg-la-Reine inscrits au CCAS.
              </Text>
              <Text style={styles.questionText}>Êtes-vous déjà inscrit ?</Text>
            </View>

            <TouchableOpacity 
              style={[styles.btn, styles.btnPrimary]} 
              onPress={() => transitionTo(1)}
            >
              <Text style={styles.btnTextPrimary}>Oui, je suis inscrit</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.btn, styles.btnOutline]} 
              onPress={() => Alert.alert("Inscription", "Veuillez contacter le CCAS de Bourg-la-Reine au 01 79 71 41 20.")}
            >
              <Text style={styles.btnTextOutline}>Non, pas encore</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              onPress={loadHistory}
              style={{ marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <Clock size={20} color={COLORS.muted} />
              <Text style={{ color: COLORS.muted, fontWeight: '700' }}>Consulter mes réservations</Text>
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* STEP 1: CONTACT INFO */}
        {step === 1 && (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <Header title="Vos coordonnées" subtitle="Pour vous confirmer le trajet" />
            <ScrollView style={styles.formScroll}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>NOM ET PRÉNOM</Text>
                <TextInput 
                  style={styles.input} 
                  placeholder="Jean Dupont"
                  value={formData.name}
                  onChangeText={(v) => handleInputChange('name', v)}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>TÉLÉPHONE</Text>
                <TextInput 
                  style={styles.input} 
                  keyboardType="phone-pad"
                  placeholder="06 12 34 56 78"
                  value={formData.phone}
                  onChangeText={(v) => handleInputChange('phone', v)}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>EMAIL</Text>
                <TextInput 
                  style={styles.input} 
                  keyboardType="email-address"
                  placeholder="votre@email.com"
                  value={formData.email}
                  onChangeText={(v) => handleInputChange('email', v)}
                />
              </View>

              <TouchableOpacity 
                style={[styles.btn, styles.btnPrimary, { marginTop: 20 }]} 
                onPress={() => transitionTo(2)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                   <Text style={styles.btnTextPrimary}>Suivant</Text>
                   <ArrowRight size={20} color="#fff" />
                </View>
              </TouchableOpacity>
            </ScrollView>
            <ProgressBar />
          </KeyboardAvoidingView>
        )}

        {/* STEP 2: ITINERARY & AUTOCOMPLETE */}
        {step === 2 && (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
            <Header title="Votre Trajet" subtitle="Où allons-nous ?" />
            <ScrollView style={styles.formScroll} keyboardShouldPersistTaps="handled">
              
              <View style={styles.inputGroup}>
                <Text style={styles.label}>DÉPART</Text>
                <View style={styles.searchContainer}>
                  <MapPin size={18} color={COLORS.muted} style={styles.searchIcon} />
                  <TextInput 
                    style={styles.inputWithIcon} 
                    placeholder="Adresse de départ"
                    value={formData.departure}
                    onChangeText={(v) => {
                      handleInputChange('departure', v);
                      setActiveField('departure');
                      fetchSuggestions(v);
                    }}
                  />
                </View>
                {activeField === 'departure' && suggestions.length > 0 && (
                  <View style={styles.suggestionList}>
                    {suggestions.map((item, i) => (
                      <TouchableOpacity 
                        key={i} 
                        style={styles.suggestionItem}
                        onPress={() => {
                          handleInputChange('departure', item.display_name);
                          setSuggestions([]);
                          setActiveField(null);
                        }}
                      >
                        <Text numberOfLines={1} style={styles.suggestionText}>{item.display_name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>DESTINATION</Text>
                <View style={styles.searchContainer}>
                  <Navigation size={18} color={COLORS.muted} style={styles.searchIcon} />
                  <TextInput 
                    style={styles.inputWithIcon} 
                    placeholder="Où allez-vous ?"
                    value={formData.destination}
                    onChangeText={(v) => {
                      handleInputChange('destination', v);
                      setActiveField('destination');
                      fetchSuggestions(v);
                    }}
                  />
                </View>
                {activeField === 'destination' && suggestions.length > 0 && (
                  <View style={styles.suggestionList}>
                    {suggestions.map((item, i) => (
                      <TouchableOpacity 
                        key={i} 
                        style={styles.suggestionItem}
                        onPress={() => {
                          handleInputChange('destination', item.display_name);
                          setSuggestions([]);
                          setActiveField(null);
                        }}
                      >
                        <Text numberOfLines={1} style={styles.suggestionText}>{item.display_name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={{ flexDirection: 'row', gap: 15 }}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.label}>DATE</Text>
                  <TextInput 
                    style={styles.input} 
                    value={formData.date}
                    onChangeText={(v) => handleInputChange('date', v)}
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.label}>HEURE RDV</Text>
                  <TextInput 
                    style={styles.input} 
                    value={formData.time}
                    placeholder="14:00"
                    onChangeText={(v) => handleInputChange('time', v)}
                  />
                </View>
              </View>

              <TouchableOpacity 
                style={[styles.btn, styles.btnPrimary, { marginTop: 20 }]} 
                onPress={() => transitionTo(3)}
              >
                <Text style={styles.btnTextPrimary}>Dernière étape</Text>
              </TouchableOpacity>
            </ScrollView>
            <ProgressBar />
          </KeyboardAvoidingView>
        )}

        {/* STEP 3: MOTIF & SUMMARY */}
        {step === 3 && (
          <ScrollView showsVerticalScrollIndicator={false}>
            <Header title="Récapitulatif" subtitle="Vérifiez vos informations" />
            
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>TRAJET</Text>
              <View style={styles.summaryRow}>
                <MapPin size={16} color={COLORS.primary} />
                <Text style={styles.summaryText}>{formData.departure}</Text>
              </View>
              <View style={styles.summaryRow}>
                <ArrowRight size={16} color={COLORS.primary} />
                <Text style={styles.summaryText}>{formData.destination}</Text>
              </View>
              
              <View style={styles.divider} />
              
              <Text style={styles.summaryTitle}>HORAIRES</Text>
              <Text style={styles.summaryText}>📅 Le {formData.date}</Text>
              <Text style={styles.summaryText}>🕐 RDV à {formData.time}</Text>

              <View style={styles.divider} />

              <View style={styles.priceContainer}>
                <Text style={styles.priceLabel}>TARIF ESTIMÉ</Text>
                <Text style={styles.priceValue}>À confirmer</Text>
                <Text style={styles.priceNote}>Le prix définitif vous sera communiqué par téléphone par l'ASAD.</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={[styles.btn, styles.btnPrimary, { marginBottom: 40 }]} 
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnTextPrimary}>Confirmer la réservation</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* STEP 4: SUCCESS */}
        {step === 4 && (
          <View style={styles.successContainer}>
            <View style={styles.checkContainer}>
              <Check size={50} color={COLORS.success} />
            </View>
            <Text style={styles.successTitle}>Demande Envoyée !</Text>
            <Text style={styles.successSubtitle}>
              Merci {formData.name.split(' ')[0] || 'à vous'}, votre demande est en cours de traitement. Un conseiller de l'ASAD va vous appeler.
            </Text>
            
            <TouchableOpacity 
              style={[styles.btn, styles.btnPrimary, { width: '100%' }]} 
              onPress={() => transitionTo(0)}
            >
              <Text style={styles.btnTextPrimary}>Retour à l'accueil</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* HISTORY VIEW OVERLAY */}
        {isHistoryOpen && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.bg, padding: 24, zIndex: 9999 }]}>
            <SafeAreaView style={{ flex: 1 }}>
              <Header title="Mes Courses" subtitle="Suivi de vos trajets" showBack={false} />
              <TouchableOpacity onPress={() => setIsHistoryOpen(false)} style={{ position: 'absolute', right: 0, top: 10 }}>
                <Text style={{ color: COLORS.secondary, fontWeight: 'bold' }}>Fermer</Text>
              </TouchableOpacity>
              
              <ScrollView showsVerticalScrollIndicator={false} style={{ marginTop: 20 }} keyboardShouldPersistTaps="handled">
                {(!formData.phone || formData.phone.length < 10) ? (
                  <View style={{ marginTop: 40 }}>
                    <Text style={[styles.label, { textAlign: 'center', marginBottom: 20, fontSize: 16 }]}>ENTREZ VOTRE NUMÉRO POUR RETROUVER VOS COURSES</Text>
                    <View style={styles.searchContainer}>
                      <Phone size={20} color={COLORS.muted} style={{ marginRight: 10 }} />
                      <TextInput 
                        style={styles.inputWithIcon}
                        keyboardType="phone-pad"
                        placeholder="06 12 34 56 78"
                        value={formData.phone}
                        onChangeText={(v) => handleInputChange('phone', v)}
                      />
                    </View>
                    <TouchableOpacity 
                      style={[styles.btn, styles.btnPrimary, { marginTop: 20 }]} 
                      onPress={async () => {
                        await AsyncStorage.setItem('@user_phone', formData.phone);
                        loadHistory();
                      }}
                    >
                      <Text style={styles.btnTextPrimary}>Rechercher mes courses</Text>
                    </TouchableOpacity>
                  </View>
                ) : history.length === 0 ? (
                  <View style={{ alignItems: 'center', marginTop: 100 }}>
                    <Car size={60} color={COLORS.muted} opacity={0.3} />
                    <Text style={{ color: COLORS.muted, textAlign: 'center', marginTop: 20 }}>Aucune réservation trouvée pour {formData.phone}.</Text>
                    <TouchableOpacity onPress={() => handleInputChange('phone', '')} style={{ marginTop: 20 }}>
                      <Text style={{ color: COLORS.secondary, fontWeight: 'bold' }}>Changer de numéro</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    {history.map(([date, items], idx) => (
                      <View key={idx} style={{ marginBottom: 25 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                          <Calendar size={18} color={COLORS.primary} style={{ marginRight: 8 }} />
                          <Text style={{ fontWeight: 'bold', fontSize: 18, color: COLORS.secondary }}>
                           {date === new Date().toISOString().split('T')[0] ? "Aujourd'hui" : date}
                          </Text>
                        </View>
                        
                        {items.map((item, index) => (
                          <TouchableOpacity 
                            key={index} 
                            style={[styles.summaryCard, { marginBottom: 12 }]}
                            onPress={() => setSelectedTrip(item)}
                          >
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                              <Text style={{ color: COLORS.muted, fontSize: 14 }}>RDV à {item.appointment_time}</Text>
                              <Text style={[
                                { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, fontSize: 10, fontWeight: 'bold', overflow: 'hidden' },
                                { backgroundColor: getStatusInfo(item).bg, color: getStatusInfo(item).color }
                              ]}>
                                {getStatusInfo(item).label}
                              </Text>
                            </View>
                            
                            <View style={styles.summaryRow}>
                              <Navigation size={16} color={COLORS.secondary} />
                              <Text style={styles.summaryText} numberOfLines={1}>{item.destination}</Text>
                            </View>
                            <ArrowRight size={14} color={COLORS.muted} style={{ marginLeft: 'auto', marginTop: -10 }} />
                          </TouchableOpacity>
                        ))}
                      </View>
                    ))}
                    <TouchableOpacity 
                      onPress={() => handleInputChange('phone', '')} 
                      style={{ alignItems: 'center', marginVertical: 20 }}
                    >
                      <Text style={{ color: COLORS.muted, textDecorationLine: 'underline' }}>Utiliser un autre numéro</Text>
                    </TouchableOpacity>
                  </>
                )}
              </ScrollView>
            </SafeAreaView>
          </View>
        )}

        {/* TRIP DETAIL OVERLAY */}
        {selectedTrip && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.bg, padding: 24, zIndex: 10000 }]}>
            <SafeAreaView style={{ flex: 1 }}>
              <TouchableOpacity onPress={() => setSelectedTrip(null)} style={styles.backButton}>
                <ArrowLeft size={24} color={COLORS.primary} />
              </TouchableOpacity>
              
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.headerTitle}>Détails du trajet</Text>
                
                <View style={[styles.summaryCard, { marginTop: 20 }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                     <View>
                        <Text style={styles.summaryTitle}>STATUT</Text>
                        <Text style={{ fontWeight: 'bold', color: getStatusInfo(selectedTrip).color, fontSize: 18 }}>
                          {getStatusInfo(selectedTrip).label}
                        </Text>
                     </View>
                     <Car size={32} color={getStatusInfo(selectedTrip).color} />
                  </View>

                  {selectedTrip.driver && (
                    <View style={{ backgroundColor: '#f0fdf4', padding: 15, borderRadius: 12, marginBottom: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                       <User size={20} color={COLORS.success} />
                       <Text style={{ color: COLORS.success, fontWeight: 'bold' }}>Chauffeur : {selectedTrip.driver}</Text>
                    </View>
                  )}

                  <Text style={styles.summaryTitle}>ITINÉRAIRE</Text>
                  <View style={styles.summaryRow}>
                    <MapPin size={20} color={COLORS.primary} />
                    <Text style={styles.summaryText}>{selectedTrip.departure}</Text>
                  </View>
                  <View style={{ height: 20, borderLeftWidth: 2, borderLeftColor: COLORS.border, marginLeft: 9, marginVertical: 5 }} />
                  <View style={styles.summaryRow}>
                    <Navigation size={20} color={COLORS.secondary} />
                    <Text style={styles.summaryText}>{selectedTrip.destination}</Text>
                  </View>

                  <View style={styles.divider} />

                  <Text style={styles.summaryTitle}>HORAIRES ET INFOS</Text>
                  <View style={styles.summaryRow}>
                    <Calendar size={18} color={COLORS.muted} />
                    <Text style={styles.summaryText}>{selectedTrip.appointment_date}</Text>
                  </View>
                  <View style={[styles.summaryRow, { marginTop: 10 }]}>
                    <Clock size={18} color={COLORS.muted} />
                    <Text style={styles.summaryText}>RDV : {selectedTrip.appointment_time}</Text>
                  </View>
                  <View style={[styles.summaryRow, { marginTop: 10 }]}>
                    <Info size={18} color={COLORS.muted} />
                    <Text style={styles.summaryText}>Motif : {selectedTrip.motif}</Text>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.priceContainer}>
                    <Text style={styles.priceLabel}>TARIF</Text>
                    <Text style={styles.priceValue}>Contactez l'ASAD</Text>
                    <Text style={{ textAlign: 'center', color: COLORS.muted, fontSize: 12, marginTop: 5 }}>
                      Le tarif définitif est fixé par l'ASAD.
                    </Text>
                  </View>
                </View>

                <TouchableOpacity 
                   style={[styles.btn, styles.btnOutline, { marginTop: 20 }]} 
                   onPress={() => Linking.openURL(`tel:0179714120`)}
                >
                   <Text style={styles.btnTextOutline}>Appeler l'ASAD</Text>
                </TouchableOpacity>
              </ScrollView>
            </SafeAreaView>
          </View>
        )}

      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  main: {
    flex: 1,
    padding: 24,
  },
  centerContent: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  heroImageContainer: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.1,
    shadowRadius: 20,
  },
  heroTitle: {
    fontSize: 42,
    fontWeight: '900',
    color: COLORS.primary,
    letterSpacing: -1,
  },
  heroSubtitle: {
    fontSize: 18,
    color: COLORS.secondary,
    fontStyle: 'italic',
    marginBottom: 40,
  },
  card: {
    backgroundColor: '#fff',
    padding: 24,
    borderRadius: 24,
    width: '100%',
    marginBottom: 30,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardText: {
    fontSize: 16,
    color: COLORS.text,
    lineHeight: 24,
    marginBottom: 15,
  },
  questionText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
  btn: {
    width: '100%',
    height: 65,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },
  btnPrimary: {
    backgroundColor: COLORS.primary,
  },
  btnOutline: {
    borderWidth: 2,
    borderColor: COLORS.secondary,
  },
  btnTextPrimary: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
  },
  btnTextOutline: {
    color: COLORS.secondary,
    fontSize: 18,
    fontWeight: '800',
  },
  header: {
    marginBottom: 30,
    paddingTop: 10,
  },
  backButton: {
    marginBottom: 15,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: '900',
    color: COLORS.text,
  },
  headerSubtitle: {
    fontSize: 16,
    color: COLORS.muted,
    marginTop: 5,
  },
  formScroll: {
    flex: 1,
  },
  inputGroup: {
    marginBottom: 20,
    position: 'relative'
  },
  label: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 8,
    letterSpacing: 1,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    height: 60,
    borderRadius: 16,
    paddingHorizontal: 20,
    fontSize: 16,
    color: COLORS.text,
  },
  searchContainer: {
    position: 'relative',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
  },
  searchIcon: {
    marginRight: 10,
  },
  inputWithIcon: {
    flex: 1,
    fontSize: 16,
    color: COLORS.text,
  },
  suggestionList: {
    backgroundColor: '#fff',
    marginTop: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    zIndex: 1000
  },
  suggestionItem: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  suggestionText: {
    fontSize: 14,
    color: COLORS.text,
  },
  progressContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 20,
  },
  progressStep: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.border,
  },
  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 24,
    marginBottom: 30,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.muted,
    marginBottom: 12,
    letterSpacing: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
    alignItems: 'center'
  },
  summaryText: {
    fontSize: 16,
    color: COLORS.text,
    fontWeight: '500',
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 20,
  },
  priceContainer: {
    backgroundColor: COLORS.bg,
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
  },
  priceLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 5,
  },
  priceValue: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.primary,
  },
  priceNote: {
    fontSize: 11,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 8,
    fontStyle: 'italic',
  },
  successContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 20,
  },
  checkContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#d1fae5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
  },
  successTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.primary,
    marginBottom: 15,
  },
  successSubtitle: {
    fontSize: 16,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 40,
  }
});
