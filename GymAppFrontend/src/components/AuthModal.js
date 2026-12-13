import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '@react-navigation/native';
import { authLogin, authRegister, requestRegistrationCode } from '../services/api';
import { performGoogleSignIn } from '../services/googleAuth';

// ─── Premium Icon-prefixed Input Field ────────────────────────────────────────
function InputField({ label, icon, value, onChangeText, placeholder, keyboardType, autoCapitalize, secureTextEntry, maxLength, autoCorrect, isDark, onSubmitEditing, returnKeyType, onFocus, onLayout }) {
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const borderColor = focused
    ? (isDark ? '#FFFFFF' : '#000000')
    : (isDark ? '#1F2937' : '#E5E5E5');

  const bgColor = isDark
    ? (focused ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)')
    : (focused ? 'rgba(0,0,0,0.04)' : '#F8F8F8');

  const iconColor = focused
    ? (isDark ? '#FB923C' : '#000000')
    : (isDark ? '#6B7280' : '#ADADAD');

  return (
    <View style={styles.inputContainer} onLayout={onLayout}>
      <Text style={[styles.inputLabel, { color: isDark ? '#9CA3AF' : '#4B5563' }]}>{label}</Text>
      <View style={[
        styles.inputRow,
        {
          borderColor,
          backgroundColor: bgColor,
          height: 48,
          alignItems: 'center',
          flexDirection: 'row',
          borderWidth: 1.5,
          borderRadius: 12,
          paddingHorizontal: 12,
        }
      ]}>
        <Ionicons
          name={icon}
          size={18}
          color={iconColor}
          style={{ marginRight: 8 }}
        />
        <TextInput
          style={{
            flex: 1,
            color: isDark ? '#F1F5F9' : '#181818',
            fontSize: 14,
            fontWeight: '500',
            height: '100%',
            outlineStyle: 'none',
            outlineWidth: 0,
          }}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={isDark ? '#4B5563' : '#CCCCCC'}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize || 'sentences'}
          secureTextEntry={secureTextEntry && !passwordVisible}
          maxLength={maxLength}
          autoCorrect={autoCorrect}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          onKeyPress={Platform.OS === 'web' ? (event) => {
            if (event.nativeEvent.key === 'Enter' && onSubmitEditing) {
              event.preventDefault?.();
              onSubmitEditing(event);
            }
          } : undefined}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => setFocused(false)}
        />
        {secureTextEntry && (
          <TouchableOpacity
            onPress={() => setPasswordVisible(v => !v)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            style={{ paddingLeft: 8 }}
          >
            <Ionicons
              name={passwordVisible ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={isDark ? '#9CA3AF' : '#6B7280'}
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function AuthModal({ visible, onClose, onSuccess }) {
  const { theme, isDark } = useTheme();
  const { login } = useAuth();
  const navigation = useNavigation();
  
  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'register'
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const scrollViewRef = useRef(null);
  const fieldOffsets = useRef({});
  const focusedField = useRef(null);

  const scrollToFocusedField = useCallback(() => {
    const fieldTop = fieldOffsets.current[focusedField.current];
    if (typeof fieldTop !== 'number') return;

    setTimeout(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, fieldTop - 12),
        animated: true,
      });
    }, 100);
  }, []);

  const handleFieldFocus = (fieldName) => {
    focusedField.current = fieldName;
    scrollToFocusedField();
  };

  const handleFieldLayout = (fieldName) => (event) => {
    fieldOffsets.current[fieldName] = event.nativeEvent.layout.y;
  };

  // Form states
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registrationCode, setRegistrationCode] = useState('');
  const [registrationVerificationStep, setRegistrationVerificationStep] = useState(false);

  useEffect(() => {
    if (visible) {
      setActiveTab('login');
    } else {
      setKeyboardVisible(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || Platform.OS === 'web') return undefined;

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      scrollToFocusedField();
    });
    const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [visible, scrollToFocusedField]);

  const resetForm = () => {
    setName('');
    setUsername('');
    setEmail('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setRegistrationCode('');
    setRegistrationVerificationStep(false);
    setErrorMsg('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleGoogleAuth = async () => {
    try {
      setGoogleLoading(true);
      setErrorMsg('');
      const res = await performGoogleSignIn();
      if (!res) return;
      if (res.user && res.token) {
        await login(res.user, res.token, true);
        resetForm();
        if (onSuccess) onSuccess();
      }
    } catch (error) {
      if (error.message === 'GOOGLE_CONFIG_MISSING') {
        setErrorMsg('Falta configurar el Google Client ID en el proyecto');
      } else {
        setErrorMsg(error.message || 'Error al autenticar con Google');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLoginSubmit = async () => {
    const inputVal = email.trim();
    if (!inputVal || !password.trim()) {
      setErrorMsg('Ingresa tu usuario o correo y contraseña');
      return;
    }
    if (inputVal.length > 40) {
      setErrorMsg('El usuario o correo no debe superar los 40 caracteres');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      const { user, token } = await authLogin(inputVal, password);
      await login(user, token, true);
      resetForm();
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error('[AuthModal] Login error:', error);
      const msg = error.message || '';
      if (msg.includes('401') || msg.includes('Invalid') || msg.includes('credentials')) {
        setErrorMsg('Usuario/correo o contraseña incorrectos');
      } else if (msg.includes('Network') || msg.includes('fetch')) {
        setErrorMsg('Sin conexión al servidor');
      } else {
        setErrorMsg('Error al iniciar sesión. Intenta de nuevo');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async () => {
    if (!name.trim() || !username.trim() || !email.trim() || !phone.trim() || !password.trim() || !confirmPassword.trim()) {
      setErrorMsg('Todos los campos son obligatorios');
      return;
    }
    if (name.trim().length > 40) {
      setErrorMsg('El nombre completo no debe superar los 40 caracteres');
      return;
    }
    if (username.trim().length > 40) {
      setErrorMsg('El nombre de usuario no debe superar los 40 caracteres');
      return;
    }
    const usernameRegex = /^[a-zA-Z0-9_-]+$/;
    if (!usernameRegex.test(username.trim())) {
      setErrorMsg('El usuario solo puede tener letras, números, _ y -');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Ingresa un correo electrónico válido');
      return;
    }
    if (!/^\d+$/.test(phone.trim())) {
      setErrorMsg('El teléfono solo puede contener números');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    const specialCharRegex = /[!@#$%^&*(),.?":{}|<>_#$-]/;
    if (!specialCharRegex.test(password)) {
      setErrorMsg('La contraseña debe incluir al menos un carácter especial');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden');
      return;
    }
    if (!registrationVerificationStep) {
      setErrorMsg('');
      setLoading(true);
      try {
        await requestRegistrationCode(name.trim(), username.trim(), email.trim(), password, confirmPassword, phone.trim());
        setRegistrationVerificationStep(true);
        setErrorMsg('');
      } catch (error) {
        setErrorMsg(parseRegistrationError(error));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!/^\d{6}$/.test(registrationCode)) {
      setErrorMsg('Ingresa el código de 6 dígitos enviado a tu correo');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const { user, token } = await authRegister(name.trim(), username.trim(), email.trim(), password, confirmPassword, phone.trim(), registrationCode);
      await login(user, token, true);
      resetForm();
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error('[AuthModal] Register error:', error);
      const raw = error.message || '';
      try {
        const parsed = JSON.parse(raw);
        const errors = parsed.errors || {};
        const firstField = Object.keys(errors)[0];
        if (firstField === 'username') {
          setErrorMsg('Ese nombre de usuario ya está en uso');
        } else if (firstField === 'email') {
          setErrorMsg('Ese correo ya está registrado');
        } else if (firstField === 'password') {
          setErrorMsg('La contraseña debe tener al menos 8 caracteres');
        } else {
          setErrorMsg(errors[firstField]?.[0] || 'Error al crear la cuenta');
        }
      } catch (_) {
        if (raw.includes('Network') || raw.includes('fetch')) {
          setErrorMsg('Sin conexión al servidor');
        } else {
          setErrorMsg('Error al crear la cuenta. Intenta de nuevo.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const parseRegistrationError = (error) => {
    const raw = error.message || '';
    try {
      const parsed = JSON.parse(raw);
      const firstField = Object.keys(parsed.errors || {})[0];
      return parsed.errors?.[firstField]?.[0] || parsed.message || 'No se pudo enviar el código';
    } catch {
      return raw.includes('Network') || raw.includes('fetch')
        ? 'Sin conexión al servidor'
        : 'No se pudo enviar el código. Verifica los datos ingresados';
    }
  };

  return (
    <>
    <Modal
      visible={visible && !registrationVerificationStep}
      animationType="slide"
      transparent={true}
      onRequestClose={handleClose}
    >
      <View style={[
        styles.overlay,
        keyboardVisible && Platform.OS === 'android' && styles.overlayKeyboard,
      ]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[
            styles.container,
            keyboardVisible && Platform.OS === 'android' && styles.containerKeyboard,
          ]}
        >
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: theme.colors.text }]}>
                {activeTab === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
              </Text>
              <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Error Message */}
            {errorMsg ? (
              <View style={styles.errorContainer}>
                <Ionicons name="alert-circle-outline" size={18} color="#EF4444" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Tab buttons */}
            <View style={[styles.tabBar, { borderBottomColor: theme.colors.border }]}>
              <TouchableOpacity
                onPress={() => { setActiveTab('login'); setErrorMsg(''); }}
                style={[
                  styles.tabButton,
                  activeTab === 'login' && { borderBottomColor: theme.colors.orange }
                ]}
              >
                <Text style={[
                  styles.tabButtonText,
                  { color: activeTab === 'login' ? theme.colors.orange : theme.colors.textSecondary }
                ]}>
                  Ingresar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => { setActiveTab('register'); setErrorMsg(''); }}
                style={[
                  styles.tabButton,
                  activeTab === 'register' && { borderBottomColor: theme.colors.orange }
                ]}
              >
                <Text style={[
                  styles.tabButtonText,
                  { color: activeTab === 'register' ? theme.colors.orange : theme.colors.textSecondary }
                ]}>
                  Registrarse
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={scrollViewRef}
              style={styles.scrollView}
              contentContainerStyle={styles.formScroll}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            >
              {activeTab === 'login' ? (
                /* LOGIN FORM */
                <View style={styles.form}>
                  <InputField
                    label="Nombre de usuario o correo electrónico"
                    icon="person-outline"
                    placeholder="Tu usuario o correo"
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={40}
                    value={email}
                    onChangeText={setEmail}
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('loginEmail')}
                    onLayout={handleFieldLayout('loginEmail')}
                  />

                  <InputField
                    label="Contraseña"
                    icon="lock-closed-outline"
                    placeholder="••••••••"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                    onSubmitEditing={handleLoginSubmit}
                    returnKeyType="done"
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('loginPassword')}
                    onLayout={handleFieldLayout('loginPassword')}
                  />

                  <TouchableOpacity
                    onPress={() => {
                      onClose();
                      navigation.navigate('ForgotPassword');
                    }}
                    style={styles.forgotPasswordButton}
                    disabled={loading || googleLoading}
                  >
                    <Text style={[styles.forgotPasswordText, { color: theme.colors.orange }]}>
                      ¿Olvidaste tu contraseña?
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submitBtn, { backgroundColor: theme.colors.orange }, (loading || googleLoading) && { opacity: 0.6 }]}
                    onPress={handleLoginSubmit}
                    disabled={loading || googleLoading}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFF" />
                    ) : (
                      <Text style={styles.submitBtnText}>ENTRAR</Text>
                    )}
                  </TouchableOpacity>

                  {/* Divider */}
                  <View style={styles.dividerRow}>
                    <View style={[styles.dividerLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB' }]} />
                    <Text style={[styles.dividerText, { color: isDark ? '#9CA3AF' : '#6B7280' }]}>o bien</Text>
                    <View style={[styles.dividerLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB' }]} />
                  </View>

                  {/* Google Button */}
                  <TouchableOpacity
                    style={[styles.btnGoogle, (googleLoading || loading) && { opacity: 0.7 }]}
                    onPress={handleGoogleAuth}
                    disabled={googleLoading || loading}
                    activeOpacity={0.85}
                  >
                    {googleLoading ? (
                      <ActivityIndicator color="#1F2937" size="small" />
                    ) : (
                      <>
                        <Ionicons name="logo-google" size={18} color="#EA4335" style={{ marginRight: 8 }} />
                        <Text style={styles.btnGoogleText}>Continuar con Google</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              ) : (
                /* REGISTER FORM */
                <View style={styles.form}>
                  <InputField
                    label="Nombre Completo"
                    icon="person-outline"
                    placeholder="Nombre completo"
                    autoCapitalize="words"
                    maxLength={40}
                    value={name}
                    onChangeText={setName}
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('registerName')}
                    onLayout={handleFieldLayout('registerName')}
                  />

                  <InputField
                    label="Nombre de usuario"
                    icon="at-outline"
                    placeholder="Nombre de usuario"
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={40}
                    value={username}
                    onChangeText={(t) => setUsername(t.replace(/\s/g, ''))}
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('registerUsername')}
                    onLayout={handleFieldLayout('registerUsername')}
                  />

                  <InputField
                    label="Correo electrónico"
                    icon="mail-outline"
                    placeholder="Correo electrónico"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    maxLength={40}
                    value={email}
                    onChangeText={setEmail}
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('registerEmail')}
                    onLayout={handleFieldLayout('registerEmail')}
                  />

                  <InputField
                    label="Teléfono (WhatsApp)"
                    icon="call-outline"
                    placeholder="Teléfono"
                    keyboardType="numeric"
                    maxLength={40}
                    value={phone}
                    onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('registerPhone')}
                    onLayout={handleFieldLayout('registerPhone')}
                  />

                  <InputField
                    label="Contraseña"
                    icon="lock-closed-outline"
                    placeholder="Mínimo 8 caracteres"
                    secureTextEntry
                    maxLength={40}
                    value={password}
                    onChangeText={setPassword}
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('registerPassword')}
                    onLayout={handleFieldLayout('registerPassword')}
                  />

                  <InputField
                    label="Confirmar Contraseña"
                    icon="lock-closed-outline"
                    placeholder="Mínimo 8 caracteres"
                    secureTextEntry
                    maxLength={40}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    onSubmitEditing={handleRegisterSubmit}
                    returnKeyType="done"
                    isDark={isDark}
                    onFocus={() => handleFieldFocus('registerConfirmPassword')}
                    onLayout={handleFieldLayout('registerConfirmPassword')}
                  />

                  <TouchableOpacity
                    style={[styles.submitBtn, { backgroundColor: theme.colors.orange }, (loading || googleLoading) && { opacity: 0.6 }]}
                    onPress={handleRegisterSubmit}
                    disabled={loading || googleLoading}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFF" />
                    ) : (
                      <Text style={styles.submitBtnText}>REGISTRARSE</Text>
                    )}
                  </TouchableOpacity>

                  {/* Divider */}
                  <View style={styles.dividerRow}>
                    <View style={[styles.dividerLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB' }]} />
                    <Text style={[styles.dividerText, { color: isDark ? '#9CA3AF' : '#6B7280' }]}>o bien</Text>
                    <View style={[styles.dividerLine, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB' }]} />
                  </View>

                  {/* Google Button */}
                  <TouchableOpacity
                    style={[styles.btnGoogle, (googleLoading || loading) && { opacity: 0.7 }]}
                    onPress={handleGoogleAuth}
                    disabled={googleLoading || loading}
                    activeOpacity={0.85}
                  >
                    {googleLoading ? (
                      <ActivityIndicator color="#1F2937" size="small" />
                    ) : (
                      <>
                        <Ionicons name="logo-google" size={18} color="#EA4335" style={{ marginRight: 8 }} />
                        <Text style={styles.btnGoogleText}>Registrarse con Google</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>

    <Modal
      visible={registrationVerificationStep}
      transparent
      animationType="fade"
      onRequestClose={() => {
        setRegistrationVerificationStep(false);
        setRegistrationCode('');
      }}
    >
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.verificationContainer}
        >
          <ScrollView
            contentContainerStyle={styles.verificationScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.verificationCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              <Ionicons name="mail-open-outline" size={42} color={theme.colors.orange} />
              <Text style={[styles.verificationTitle, { color: theme.colors.text }]}>Verifica tu correo</Text>
              <Text style={[styles.verificationSubtitle, { color: theme.colors.textSecondary }]}>
                Te enviamos un código de 6 dígitos a {email.trim()}
              </Text>
              <View style={{ width: '100%' }}>
                <InputField
                  label="Código de verificación"
                  icon="shield-checkmark-outline"
                  placeholder="000000"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={registrationCode}
                  onChangeText={text => setRegistrationCode(text.replace(/\D/g, ''))}
                  isDark={isDark}
                />
              </View>
              {errorMsg ? (
                <Text style={styles.verificationError}>{errorMsg}</Text>
              ) : null}
              <TouchableOpacity
                style={[styles.submitBtn, { width: '100%', backgroundColor: theme.colors.orange }, loading && { opacity: 0.6 }]}
                onPress={handleRegisterSubmit}
                disabled={loading}
              >
                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.submitBtnText}>CONFIRMAR Y REGISTRARSE</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setRegistrationVerificationStep(false);
                  setRegistrationCode('');
                  setErrorMsg('');
                }}
                style={styles.cancelVerificationButton}
              >
                <Text style={[styles.cancelVerificationText, { color: theme.colors.textSecondary }]}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  overlayKeyboard: {
    justifyContent: 'flex-start',
    paddingTop: 8,
    paddingBottom: 0,
  },
  container: {
    width: '100%',
    maxWidth: 440,
    height: '85%',
    maxHeight: Platform.OS === 'web' ? '88vh' : '92%',
  },
  containerKeyboard: {
    height: '100%',
    maxHeight: '100%',
  },
  verificationContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
  },
  verificationScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
  },
  modalCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    maxHeight: '100%',
    display: 'flex',
    flexDirection: 'column',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 10,
  },
  verificationCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  verificationTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 8,
  },
  verificationSubtitle: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 18,
  },
  verificationError: {
    color: '#EF4444',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
  },
  cancelVerificationButton: {
    paddingVertical: 8,
    marginTop: 4,
  },
  cancelVerificationText: {
    fontSize: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: 'bold',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingHorizontal: 10,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  scrollView: {
    flex: 1,
    width: '100%',
  },
  formScroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    marginBottom: 11,
  },
  inputRow: {},
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '500',
    marginBottom: 5,
  },
  forgotPasswordButton: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
    marginTop: -3,
    marginBottom: 6,
  },
  forgotPasswordText: {
    fontSize: 12,
    fontWeight: '500',
    opacity: 0.7,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  submitBtn: {
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 10,
  },
  submitBtnText: {
    color: '#FFF',
    fontSize: 14.5,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    marginHorizontal: 20,
    padding: 9,
    borderRadius: 8,
    marginBottom: 8,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12.5,
    marginLeft: 8,
    flex: 1,
  },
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
  },
  dividerText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  btnGoogle: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  btnGoogleText: {
    color: '#1F2937',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
