// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {FocusEvent, ForwardedRef, ReactElement} from 'react'
import type {AnnotationType, Extension, Transaction} from '@codemirror/state'
import type {KeyBinding} from '@codemirror/view'

import type {TextAreaProperties} from '../../../implementations/type'

import type {
    Reference as InputEventMapperReference
} from '../InputEventMapperWrapper/index'
import type {CodeMirrorProps, EditorReference} from '../type'

import {forwardRef, useEffect, useImperativeHandle, useRef} from 'react'
import {useMemorizedValue, useReferenceState} from 'react-generic-tools'

import {
    autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap
} from '@codemirror/autocomplete'
import {defaultKeymap, history, historyKeymap} from '@codemirror/commands'
import {css} from '@codemirror/lang-css'
import {javascript} from '@codemirror/lang-javascript'
import {
    bracketMatching,
    defaultHighlightStyle,
    foldGutter,
    foldKeymap,
    indentOnInput,
    syntaxHighlighting
} from '@codemirror/language'
import {lintKeymap} from '@codemirror/lint'
import {highlightSelectionMatches, searchKeymap} from '@codemirror/search'
import {Annotation, EditorState} from '@codemirror/state'
import {
    crosshairCursor,
    drawSelection,
    dropCursor,
    EditorView,
    highlightActiveLine,
    highlightActiveLineGutter,
    highlightSpecialChars,
    keymap,
    lineNumbers,
    rectangularSelection
} from '@codemirror/view'

import InputEventMapper from '../InputEventMapperWrapper/index'
import cssClassNames from '../style.module.css'
// endregion
export const BASIC_KEYMAPS: Array<KeyBinding> =
    autocompletion as typeof autocompletion | undefined ?
        [
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...foldKeymap,
            ...completionKeymap,
            ...lintKeymap
        ] as Array<KeyBinding> :
        []
export const BASIC_EXTENSIONS: Extension =
    EditorView as typeof EditorView | undefined ?
        [
            lineNumbers(),
            highlightActiveLineGutter(),
            highlightSpecialChars(),
            history(),
            foldGutter(),
            drawSelection(),
            dropCursor(),
            EditorState.allowMultipleSelections.of(true),
            indentOnInput(),
            syntaxHighlighting(defaultHighlightStyle, {fallback: true}),
            bracketMatching(),
            closeBrackets(),
            autocompletion(),
            rectangularSelection(),
            crosshairCursor(),
            highlightActiveLine(),
            highlightSelectionMatches(),
            keymap.of(BASIC_KEYMAPS)
        ] as const :
        []
export const CSS_CLASS_NAMES = cssClassNames
/*
    NOTE: Marks transactions synchronizing externally given values, so they
    are not reported as user input.
*/
export const EXTERNAL_VALUE_UPDATE: AnnotationType<boolean> =
    Annotation as typeof Annotation | undefined ?
        Annotation.define<boolean>() :
        undefined as unknown as AnnotationType<boolean>

/**
 * Determines code language support for given mode name.
 * @param name - Mode name to determine language support for.
 * @returns Language support or "undefined" if not supported.
 */
export const determineMode = (
    name?: string
): (
    /*
        NOTE: Language packages may bring their own "@codemirror/language"
        version (all of them resolve to the same one here).
    */
    ReturnType<typeof css> | undefined
) => {
    if (!name)
        return undefined

    if (
        javascript as (object | undefined) &&
        [
            'js', 'jsx',
            'ts', 'tsx',
            'script', 'javascript',
            'typescript'
        ].includes(name.toLowerCase())
    )
        return javascript({jsx: true, typescript: true})

    if (
        css as (object | undefined) &&
        [
            'css',
            'style',
            'styles',
            'cascadingstylesheet',
            'cascadingstylesheets'
        ].includes(name.toLowerCase())
    )
        return css()
}

export interface Reference extends EditorReference {
    editorView: EditorView | null
    editorViewReference: HTMLDivElement | null
}

export const Index = forwardRef((
    properties: CodeMirrorProps, reference?: ForwardedRef<Reference>
): ReactElement => {
    if (!(
        autocompletion as typeof autocompletion | undefined &&
        history as typeof history | undefined &&
        syntaxHighlighting as typeof syntaxHighlighting | undefined &&
        lintKeymap as typeof lintKeymap | undefined &&
        searchKeymap as typeof searchKeymap | undefined &&
        EditorState as typeof EditorState | undefined &&
        EditorView as typeof EditorView | undefined
    ))
        throw Error('Missing codemirror dependencies.')

    const value = properties.value ?? ''

    const modeName = properties.editor?.modeName
    const mode = useMemorizedValue(
        properties.editor?.mode ?? determineMode(modeName),
        properties.editor?.mode,
        modeName
    )

    const [inputEventMapperReference, setInputEventMapperReference] =
        useReferenceState<InputEventMapperReference | null>(null)
    const [editorView, setEditorView] =
        useReferenceState<EditorView | null>(null)
    const [editorViewReference, setEditorViewReference] =
        useReferenceState<HTMLDivElement | null>(null)

    useImperativeHandle(
        reference,
        () => ({
            input: inputEventMapperReference,
            editorView,
            editorViewReference
        }),
        [inputEventMapperReference, editorView, editorViewReference]
    )

    /*
        NOTE: We do need to store the input event mapper reference in a ref
        here, because otherwise we would need to re-initialize the editor on
        every change of the input event mapper reference, which would cause a
        lot of performance issues and also cause the editor to lose focus on
        every change of the input event mapper reference.
     */
    const internalInputEventMapperReference =
        useRef(inputEventMapperReference)
    internalInputEventMapperReference.current = inputEventMapperReference
    useEffect(
        () => {
            if (!editorViewReference)
                return

            const state = EditorState.create({
                doc: String(value),
                extensions: [
                    BASIC_EXTENSIONS,
                    EditorState.changeFilter.of((transaction: Transaction) => {
                        const newValue = transaction.state.doc.toString()
                        if (
                            !transaction.annotation(EXTERNAL_VALUE_UPDATE) &&
                            transaction.startState.doc.toString() !== newValue
                        ) {
                            if (
                                properties.maximumLength !== undefined &&
                                newValue.length > properties.maximumLength
                            )
                                return false

                            if (properties.disabled)
                                return true

                            internalInputEventMapperReference
                                .current?.eventMapper
                                .input(newValue, {transaction})

                            if (properties.onChange)
                                properties.onChange(newValue)
                        }

                        return true
                    }),
                    mode ?? []
                ]
            })

            setEditorView(new EditorView({
                state,
                parent: editorViewReference
            }))

            return () => {
                if (editorView) {
                    editorView.destroy()
                    setEditorView(null)
                }
            }
        },
        [editorViewReference, mode?.language.name]
    )

    // NOTE: Synchronizes externally changed values into the editor.
    useEffect(
        () => {
            if (editorView && String(value) !== editorView.state.doc.toString())
                editorView.dispatch({
                    annotations: EXTERNAL_VALUE_UPDATE.of(true),
                    changes: {
                        from: 0,
                        insert: String(value),
                        to: editorView.state.doc.length
                    }
                })
        },
        [editorView, value]
    )

    const textAreaDomNode =
        inputEventMapperReference?.input?.input
    useEffect(
        () => {
            const resizeObserver = new ResizeObserver(() => {
                const clientHeight = textAreaDomNode?.clientHeight

                if (editorViewReference && clientHeight) {
                    const scrollableViewNode: HTMLDivElement | null =
                        editorViewReference.querySelector('.cm-scroller')
                    if (scrollableViewNode) {
                        const newHeightValue = String(clientHeight) + 'px'
                        editorViewReference.style.height = newHeightValue
                        scrollableViewNode.style.height = newHeightValue

                        return
                    }
                }
            })
            if (textAreaDomNode)
                resizeObserver.observe(textAreaDomNode)

            return () => {
                resizeObserver.disconnect()
            }
        },
        [editorViewReference, textAreaDomNode]
    )

    return <InputEventMapper
        {...(properties as TextAreaProperties)}

        ref={setInputEventMapperReference}

        value={value as string | undefined}

        classNamePrefix={CSS_CLASS_NAMES.codeEditor}

        onLabelClick={useMemorizedValue(
            () => {
                editorViewReference?.focus()
            },
            editorViewReference
        )}
    >
        <div
            ref={setEditorViewReference}

            onBlur={useMemorizedValue(
                (event: FocusEvent<HTMLDivElement>) => {
                    inputEventMapperReference?.eventMapper.blur(event)

                    if (properties.onBlur)
                        properties.onBlur(event)
                },
                inputEventMapperReference?.eventMapper.blur,
                properties.onBlur
            )}
            onFocus={useMemorizedValue(
                (event: FocusEvent<HTMLDivElement>) => {
                    inputEventMapperReference?.eventMapper.focus(event)

                    if (properties.onFocus)
                        properties.onFocus(event)
                },
                inputEventMapperReference?.eventMapper.focus,
                properties.onFocus
            )}

            className={
                `${CSS_CLASS_NAMES.codeEditorView} mdc-text-field__input`
            }
        ></div>
    </InputEventMapper>
})

export default Index
