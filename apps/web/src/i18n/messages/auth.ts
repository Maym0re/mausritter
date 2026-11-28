import { defineMessages } from '../core';

export const auth = defineMessages(
  {
    signInTitle: 'Sign in',
    registerTitle: 'Create an account',
    displayName: 'Display name',
    displayNameHint: 'Shown to your table.',
    email: 'Email',
    password: 'Password',
    passwordHint: 'At least 8 characters.',
    signIn: 'Sign in',
    createAccount: 'Create account',
    badLogin: 'That email and password don’t match.',
    registerFailed: 'Could not create the account.',
    newHere: 'New here? ',
    haveAccount: 'Already have an account? ',
    createAnAccount: 'Create an account',
  },
  {
    ru: {
      signInTitle: 'Вход',
      registerTitle: 'Создать аккаунт',
      displayName: 'Имя',
      displayNameHint: 'Его увидят остальные за столом.',
      email: 'Почта',
      password: 'Пароль',
      passwordHint: 'Не короче 8 символов.',
      signIn: 'Войти',
      createAccount: 'Создать аккаунт',
      badLogin: 'Почта и пароль не подходят.',
      registerFailed: 'Не получилось создать аккаунт.',
      newHere: 'Впервые здесь? ',
      haveAccount: 'Уже есть аккаунт? ',
      createAnAccount: 'Создать аккаунт',
    },
  },
);
