import test from 'node:test';
import assert from 'node:assert/strict';
import {welcomeMailbox} from '../server/russian-fresh-account.js';

test('registration aliases share one BOX grant without rewriting login addresses',()=>{
 assert.equal(welcomeMailbox('Sport.Buddy+race@gmail.com'),'sportbuddy@gmail.com');
 assert.equal(welcomeMailbox('sport.buddy+team@ya.ru'),welcomeMailbox('sport-buddy@yandex.ru'));
 assert.equal(welcomeMailbox('buddy+1@example.test'),'buddy@example.test');
 assert.notEqual(welcomeMailbox('sport.buddy@example.test'),welcomeMailbox('sportbuddy@example.test'));
 assert.notEqual(welcomeMailbox('sport.buddy@yandex.ru'),welcomeMailbox('sportbuddy@yandex.ru'));
 assert.notEqual(welcomeMailbox('buddy@gmail.com'),welcomeMailbox('buddy@ya.ru'));
});
