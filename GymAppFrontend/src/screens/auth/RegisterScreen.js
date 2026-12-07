import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ImageBackground,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
  ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { authRegister, requestRegistrationCode } from '../../services/api';
import { performGoogleSignIn } from '../../services/googleAuth';
import { useTheme } from '../../context/ThemeContext';

export default function RegisterScreen({ navigation }) {
  const { theme } = useTheme();
  const [accepted, setAccepted] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [registrationCode, setRegistrationCode] = useState('');
  const [verificationStep, setVerificationStep] = useState(false);

  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('error');
  const [toastVisible, setToastVisible] = useState(false);

  const { login } = useAuth();
  const { width } = useWindowDimensions();
  const isCompactScreen = width < 480;
  const inputHalfStyle = isCompactScreen ? styles.inputFull : styles.inputHalf;

  const showToast = (message, type = 'error') => {
    setToastMessage(message);
    setToastType(type);
    setToastVisible(true);
    setTimeout(() => {
      setToastVisible(false);
    }, 3500);
  };

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      const res = await performGoogleSignIn();
      if (!res) return;
      if (res.user && res.token) {
        showToast(`¡Bienvenido, ${res.user.name || 'Cliente'}!`, 'success');
        setTimeout(async () => {
          await login(res.user, res.token, true);
        }, 800);
      }
    } catch (error) {
      if (error.message === 'GOOGLE_CONFIG_MISSING') {
        showToast('Falta configurar el Google Client ID en el proyecto', 'error');
      } else {
        showToast(error.message || 'Error al autenticar con Google', 'error');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!fullName || !username || !email || !password) {
      showToast('Por favor completa todos los campos requeridos', 'error');
      return;
    }

    // Validar nombre sin números
    const nameRegex = /^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/;
    if (!nameRegex.test(fullName)) {
      showToast('El nombre no puede contener números ni caracteres especiales', 'error');
      return;
    }

    // Validar username: solo letras, números, guion y guion bajo
    const usernameRegex = /^[a-zA-Z0-9_-]+$/;
    if (!usernameRegex.test(username)) {
      showToast('El usuario solo puede contener letras, números, _ y -', 'error');
      return;
    }

    if (password !== confirmPassword) {
      showToast('Las contraseñas no coinciden', 'error');
      return;
    }

    if (!accepted) {
      showToast('Debes aceptar los términos y condiciones', 'error');
      return;
    }

    try {
      setLoading(true);
      if (!verificationStep) {
        await requestRegistrationCode(fullName, username, email, password, confirmPassword, phone);
        setVerificationStep(true);
        showToast('Código enviado. Revisa tu correo electrónico.', 'success');
      } else {
        if (!/^\d{6}$/.test(registrationCode)) {
          showToast('Ingresa el código de 6 dígitos recibido por correo', 'error');
          return;
        }
        const { user, token } = await authRegister(fullName, username, email, password, confirmPassword, phone, registrationCode);
        showToast('¡Cuenta creada con éxito!', 'success');
        await login(user, token);
      }

    } catch (error) {
      console.error('Register error:', error);
      let errorMsg = 'No se pudo crear la cuenta. Intenta de nuevo';
      const raw = error.message || '';
      // Intentar parsear el JSON de error de Laravel
      try {
        const parsed = JSON.parse(raw);
        const errors = parsed.errors || {};
        const firstField = Object.keys(errors)[0];
        if (firstField) {
          const firstMsg = errors[firstField][0] || '';
          if (firstField === 'email' || firstMsg.includes('email')) {
            errorMsg = firstMsg.includes('taken') || firstMsg.includes('already')
              ? 'Ese correo ya está registrado'
              : 'El correo no es válido';
          } else if (firstField === 'username') {
            errorMsg = firstMsg.includes('taken') || firstMsg.includes('already')
              ? 'Ese nombre de usuario ya está en uso'
              : 'El nombre de usuario no es válido';
          } else if (firstField === 'password') {
            errorMsg = 'La contraseña debe tener al menos 8 caracteres';
          } else if (firstField === 'name') {
            errorMsg = 'El nombre no es válido';
          } else {
            errorMsg = firstMsg || errorMsg;
          }
        } else if (parsed.message) {
          if (parsed.message.includes('taken') || parsed.message.includes('already')) {
            errorMsg = 'Ese correo ya está registrado';
          }
        }
      } catch (_) {
        // Si no es JSON, verificar texto plano
        if (raw.includes('email') && (raw.includes('taken') || raw.includes('already'))) {
          errorMsg = 'Ese correo ya está registrado';
        } else if (raw.includes('Network') || raw.includes('fetch')) {
          errorMsg = 'Sin conexión. Espera un momento y vuelve a intentar';
        }
      }
      showToast(errorMsg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ImageBackground
      source={{ uri: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?q=80&w=1600&auto=format&fit=crop' }}
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      resizeMode="cover"
    >
      <View style={[styles.backdrop, { backgroundColor: theme.isDark ? 'rgba(8, 10, 14, 0.55)' : 'rgba(255, 255, 255, 0.72)' }]} />

      {toastVisible && (
        <View style={styles.toast}>
          <Ionicons
            name={toastType === 'success' ? 'checkmark-circle' : 'alert-circle'}
            size={20}
            color={toastType === 'success' ? '#10B981' : '#EF4444'}
          />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      )}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.content}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, isCompactScreen && styles.scrollContentCompact]}
          showsVerticalScrollIndicator={isCompactScreen}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          <View style={[styles.card, isCompactScreen && styles.cardCompact, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <View style={styles.cardHeader}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={26} color={theme.colors.text} />
              </TouchableOpacity>
              <Text style={[styles.brand, { color: theme.colors.text }]}>GIGAFIT GYM</Text>
            </View>

            <Text style={[styles.title, isCompactScreen && styles.titleCompact, { color: theme.colors.text }]}>Crear cuenta</Text>

            <View style={styles.formRow}>
              <View style={[styles.inputWrapper, inputHalfStyle, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Ionicons name="person-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  placeholder="Nombre completo"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.inputWithIcon, { color: theme.colors.text }]}
                  autoCapitalize="words"
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
              <View style={[styles.inputWrapper, inputHalfStyle, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Ionicons name="mail-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  placeholder="Correo electrónico"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.inputWithIcon, { color: theme.colors.text }]}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />
              </View>
            </View>

            <View style={styles.formRow}>
              <View style={[styles.inputWrapper, inputHalfStyle, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Ionicons name="at-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  placeholder="Usuario"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.inputWithIcon, { color: theme.colors.text }]}
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={username}
                  onChangeText={(t) => setUsername(t.replace(/\s/g, ''))}
                />
              </View>
              <View style={[styles.inputWrapper, inputHalfStyle, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Ionicons name="call-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  placeholder="Teléfono (opcional)"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.inputWithIcon, { color: theme.colors.text }]}
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                />
              </View>
            </View>

            <View style={styles.formRow}>
              <View style={[styles.inputWrapper, inputHalfStyle, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Ionicons name="lock-closed-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  placeholder="Contraseña"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.inputWithIcon, { color: theme.colors.text }]}
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </View>
              <View style={[styles.inputWrapper, inputHalfStyle, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Ionicons name="lock-closed-outline" size={18} color="#9CA3AF" style={styles.inputIcon} />
                <TextInput
                  placeholder="Confirmar contraseña"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.inputWithIcon, { color: theme.colors.text }]}
                  secureTextEntry
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                />
              </View>
            </View>

            {verificationStep && (
              <View style={[styles.inputWrapper, { backgroundColor: theme.colors.surface, borderColor: theme.colors.orange, marginBottom: 14 }]}>
                <Ionicons name="shield-checkmark-outline" size={18} color={theme.colors.orange} style={styles.inputIcon} />
                <TextInput
                  placeholder="Código de verificación enviado a tu correo"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.inputWithIcon, { color: theme.colors.text }]}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={registrationCode}
                  onChangeText={text => setRegistrationCode(text.replace(/\D/g, ''))}
                />
              </View>
            )}

            <TouchableOpacity style={styles.checkRow} onPress={() => setAccepted(!accepted)}>
              <View style={[styles.checkbox, { borderColor: theme.colors.border }, accepted && { backgroundColor: theme.colors.orange, borderColor: theme.colors.orange }]}>
                {accepted ? <Text style={styles.checkboxTick}>✓</Text> : null}
              </View>
              <Text style={[styles.checkText, { color: theme.colors.textSecondary || theme.colors.secondaryText }]}>Acepto términos y condiciones</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.btn, { backgroundColor: theme.colors.orange, borderColor: theme.colors.orange }, (loading || googleLoading) && styles.btnDisabled]} onPress={handleRegister} disabled={loading || googleLoading}>
              {loading
                ? <ActivityIndicator color="#FFFFFF" />
                : <Text style={styles.btnText}>{verificationStep ? 'VERIFICAR Y CREAR CUENTA' : 'ENVIAR CÓDIGO'}</Text>
              }
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={[styles.dividerText, { color: theme.colors.textSecondary || theme.colors.secondaryText }]}>o bien</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google Sign In Button */}
            <TouchableOpacity
              style={[styles.btnGoogle, (googleLoading || loading) && { opacity: 0.7 }]}
              onPress={handleGoogleSignIn}
              disabled={googleLoading || loading}
              activeOpacity={0.85}
            >
              {googleLoading ? (
                <ActivityIndicator color="#1F2937" size="small" />
              ) : (
                <>
                  <Ionicons name="logo-google" size={19} color="#EA4335" style={{ marginRight: 10 }} />
                  <Text style={styles.btnGoogleText}>Registrarse con Google</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.loginLinkRow}
              onPress={() => navigation.navigate('Login')}
            >
              <Text style={styles.loginLinkText}>
                ¿Ya tienes cuenta? <Text style={styles.loginLinkHighlight}>Inicia sesión</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8, 10, 14, 0.55)'
  },
  toast: {
    position: 'absolute',
    bottom: 50,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 100,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)'
  },
  toastText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '500',
  },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40 },
  scrollContentCompact: { justifyContent: 'flex-start', paddingVertical: 20 },
  card: {
    width: '100%',
    maxWidth: 600, // Made wider
    backgroundColor: 'rgba(21, 24, 32, 0.75)',
    borderRadius: 24,
    paddingVertical: 40,
    paddingHorizontal: 32
  },
  cardCompact: { paddingVertical: 24, paddingHorizontal: 20 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  backButton: {
    position: 'absolute',
    left: -5,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { color: '#FB923C', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#FFFFFF', textAlign: 'center', fontSize: 24, fontWeight: '700', marginBottom: 28, letterSpacing: 0.5, textTransform: 'uppercase' },
  titleCompact: { marginBottom: 20 },
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    height: 50,
    paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 8, opacity: 0.7 },
  inputWithIcon: {
    flex: 1,
    height: '100%',
    color: '#FFFFFF',
    fontSize: 14.5
  },
  inputHalf: { width: '48%' },
  inputFull: { width: '100%', marginBottom: 12 },
  checkRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#60A5FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8
  },
  checkboxChecked: { backgroundColor: '#FB923C' },
  checkboxTick: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  checkText: { color: '#C7D2FE', fontSize: 12 },
  btn: {
    backgroundColor: '#FB923C',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center'
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnText: { color: '#FFFFFF', fontWeight: '700', letterSpacing: 0.5 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginVertical: 14,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  dividerText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '500',
  },
  btnGoogle: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    borderRadius: 999,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  btnGoogleText: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  loginLinkRow: {
    alignItems: 'center',
    marginTop: 4,
    paddingVertical: 6,
  },
  loginLinkText: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  loginLinkHighlight: {
    color: '#FB923C',
    fontWeight: '700',
  },
});
