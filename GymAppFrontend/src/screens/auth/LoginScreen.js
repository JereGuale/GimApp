
import { View, Text, TouchableOpacity, StyleSheet, Image, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView } from 'react-native';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { authLogin } from '../../services/api';
import { performGoogleSignIn } from '../../services/googleAuth';
import { useTheme } from '../../context/ThemeContext';

export default function LoginScreen({ navigation }) {
  const { theme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('error');
  const [toastVisible, setToastVisible] = useState(false);

  const { login } = useAuth();

  const showToast = (message, type = 'error') => {
    setToastMessage(message);
    setToastType(type);
    setToastVisible(true);
    setTimeout(() => {
      setToastVisible(false);
    }, 3500);
  };

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      showToast('Ingresa correo y contraseña', 'error');
      return;
    }
    try {
      setLoading(true);
      const { user, token } = await authLogin(username.trim(), password);
      showToast('¡Inicio de sesión exitoso!', 'success');
      await login(user, token, keepLoggedIn);
    } catch (error) {
      const msg = error.message || '';
      if (msg.includes('401') || msg.includes('credentials') || msg.includes('Invalid')) {
        showToast('Correo o contraseña incorrectos', 'error');
      } else if (msg.includes('Network') || msg.includes('fetch')) {
        showToast('Sin conexión al servidor. Intenta en un momento', 'error');
      } else {
        showToast('Error al iniciar sesión. Intenta de nuevo', 'error');
      }
      console.error('Login error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      const res = await performGoogleSignIn();
      if (!res) return;
      if (res.user && res.token) {
        showToast(`¡Bienvenido, ${res.user.name || 'Cliente'}!`, 'success');
        await login(res.user, res.token, keepLoggedIn);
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

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Image
        source={require('../../../assets/images/fitnesgim.png')}
        style={styles.bgImage}
      />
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

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.content}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.logoHeader}>
            <Image
              source={require('../../../assets/images/gigafit-gym-logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={[styles.logo, { color: theme.colors.text }]}>GIGAFIT GYM</Text>
            <Text style={[styles.subtitle, { color: theme.colors.textSecondary || theme.colors.secondaryText }]}>Tu gimnasio en tu mano</Text>
          </View>

          <View style={styles.inputGroup}>
            <View style={[styles.inputWrapper, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              <Ionicons name="person-outline" size={20} color="#9CA3AF" style={styles.inputIcon} />
              <TextInput
                placeholder="Correo electrónico o usuario"
                placeholderTextColor="#9CA3AF"
                style={[styles.inputWithIcon, { color: theme.colors.text }]}
                autoCapitalize="none"
                autoCorrect={false}
                value={username}
                onChangeText={setUsername}
              />
            </View>

            <View style={[styles.inputWrapper, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              <Ionicons name="lock-closed-outline" size={20} color="#9CA3AF" style={styles.inputIcon} />
              <TextInput
                placeholder="Contraseña"
                placeholderTextColor="#9CA3AF"
                style={[styles.inputWithIcon, { color: theme.colors.text }]}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(v => !v)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                style={{ paddingLeft: 8 }}
              >
                <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color="#9CA3AF" />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={styles.checkboxContainer}
            onPress={() => setKeepLoggedIn(!keepLoggedIn)}
            activeOpacity={0.8}
          >
            <View style={[styles.checkbox, { borderColor: theme.colors.border }, keepLoggedIn && { backgroundColor: theme.colors.orange, borderColor: theme.colors.orange }]}>
              {keepLoggedIn && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
            </View>
            <Text style={[styles.checkboxLabel, { color: theme.colors.textSecondary || theme.colors.secondaryText }]}>Guardar inicio de sesión</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.btn, { backgroundColor: theme.colors.orange, borderColor: theme.colors.orange }, loading && { opacity: 0.6 }]} onPress={handleLogin} disabled={loading || googleLoading}>
            {loading
              ? <ActivityIndicator color="#FFFFFF" />
              : <Text style={styles.btnText}>INICIAR SESIÓN</Text>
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
                <Text style={styles.btnGoogleText}>Continuar con Google</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.linksRow}>
            <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
              <Text style={styles.link}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.link}>Crear cuenta</Text>
            </TouchableOpacity>
          </View>

        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F14' },
  bgImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '110%',
    resizeMode: 'cover',
  },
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
  content: { flex: 1 },
  scrollView: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: 'rgba(21, 24, 32, 0.75)',
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center'
  },
  logoHeader: { alignItems: 'center', marginBottom: 20 },
  logoImage: { width: 128, height: 120, marginBottom: 4 },
  logo: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: 0.8 },
  subtitle: { color: '#9CA3AF', fontSize: 13, marginTop: 4, fontWeight: '500' },
  inputGroup: { width: '100%', gap: 12, marginBottom: 18 },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    height: 50,
    paddingHorizontal: 14,
    width: '100%'
  },
  inputIcon: { marginRight: 8, opacity: 0.7 },
  inputWithIcon: {
    flex: 1,
    height: '100%',
    color: '#FFFFFF',
    fontSize: 14.5
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginBottom: 20,
    marginTop: -8,
    marginLeft: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)'
  },
  checkboxChecked: {
    backgroundColor: '#FB923C',
    borderColor: '#FB923C'
  },
  checkboxLabel: {
    color: '#9CA3AF',
    fontSize: 14,
  },
  btn: {
    width: '100%',
    backgroundColor: '#FB923C',
    paddingVertical: 14,
    borderRadius: 999,
    marginBottom: 14
  },
  btnText: { color: '#FFFFFF', textAlign: 'center', fontWeight: '700', letterSpacing: 0.5 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginVertical: 10,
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
  linksRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10
  },
  link: { color: '#C7D2FE', fontSize: 12 },
  roleButtonsContainer: {
    width: '100%',
    gap: 10,
    marginTop: 16
  },
  roleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)'
  },
  roleButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600'
  }
});
